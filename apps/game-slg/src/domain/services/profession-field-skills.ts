/**
 * 《삼국지: 천하결전》 6대 직업 2.5D 전장 직접 시전 도메인 서비스
 * - 천공(투석기·전탑), 기좌(화공·매복), 청낭(치료막사·연단), 병참(치중영), 신행(은신 기습), 진군(선봉 깃발)
 * - 외부 API 비용 0원 · 순수 결정론적 TypeScript 도메인 로직
 */

import type { SlgProfessionId } from "./pioneering-rules";
import type { TacticalStructureEntity, TacticalStructureKind } from "./battlefield-structures";

export type ProfessionFieldSkillId =
  | "ENGINEER_CATAPULT"
  | "ENGINEER_ARROW_TOWER"
  | "STRATEGIST_FIRE_ATTACK"
  | "STRATEGIST_AMBUSH_TRAP"
  | "HEALER_FIELD_TENT"
  | "HEALER_ELIXIR"
  | "LOGISTICS_SUPPLY_DEPOT"
  | "RANGER_STEALTH_RAID"
  | "VANGUARD_BANNER";

export interface FieldSkillResourceCost {
  readonly food: number;
  readonly wood: number;
  readonly iron: number;
  readonly stone: number;
}

export interface ProfessionFieldSkillSpec {
  readonly id: ProfessionFieldSkillId;
  readonly professionId: SlgProfessionId;
  readonly name: string;
  readonly icon: string;
  readonly shortDesc: string;
  readonly cost: FieldSkillResourceCost;
  readonly cooldownSec: number;
  readonly structureKind: TacticalStructureKind | null;
  readonly structureName: string | null;
  readonly structureHp: number;
  readonly rangeTiles: number;
  readonly supplyRadius: number;
  readonly troopBonus: number;
  readonly resourceGrant: FieldSkillResourceCost;
  readonly activateChargeBoost: boolean;
  readonly floatingColor: string;
}

export const PROFESSION_FIELD_SKILLS: ReadonlyArray<ProfessionFieldSkillSpec> = [
  {
    id: "ENGINEER_CATAPULT",
    professionId: "ENGINEER",
    name: "투석기 설치",
    icon: "🪨",
    shortDesc: "사거리 3칸 공성 투석기 배치 · 주변 적/성문 포격",
    cost: { food: 0, wood: 600, iron: 1200, stone: 400 },
    cooldownSec: 45,
    structureKind: "CATAPULT",
    structureName: "천공 투석기",
    structureHp: 1100,
    rangeTiles: 3,
    supplyRadius: 0,
    troopBonus: 0,
    resourceGrant: { food: 0, wood: 0, iron: 0, stone: 0 },
    activateChargeBoost: false,
    floatingColor: "#f59e0b",
  },
  {
    id: "ENGINEER_ARROW_TOWER",
    professionId: "ENGINEER",
    name: "전탑 구축",
    icon: "🗼",
    shortDesc: "사거리 2칸 아군 화살탑 구축 · 적 행군 자동 견제",
    cost: { food: 0, wood: 900, iron: 400, stone: 700 },
    cooldownSec: 30,
    structureKind: "ARROW_TOWER",
    structureName: "아군 전탑",
    structureHp: 950,
    rangeTiles: 2,
    supplyRadius: 0,
    troopBonus: 0,
    resourceGrant: { food: 0, wood: 0, iron: 0, stone: 0 },
    activateChargeBoost: false,
    floatingColor: "#38bdf8",
  },
  {
    id: "STRATEGIST_FIRE_ATTACK",
    professionId: "STRATEGIST",
    name: "화공 연소",
    icon: "🔥",
    shortDesc: "선택 타일에 화공 연소 지대 시전 · 적군 지속 피해",
    cost: { food: 800, wood: 400, iron: 0, stone: 0 },
    cooldownSec: 40,
    structureKind: "FIRE_ZONE",
    structureName: "기좌 화공지대",
    structureHp: 700,
    rangeTiles: 2,
    supplyRadius: 0,
    troopBonus: 0,
    resourceGrant: { food: 0, wood: 0, iron: 0, stone: 0 },
    activateChargeBoost: false,
    floatingColor: "#fb7185",
  },
  {
    id: "STRATEGIST_AMBUSH_TRAP",
    professionId: "STRATEGIST",
    name: "매복 함정",
    icon: "🪤",
    shortDesc: "길목에 매복 함정 설치 · 적 침공 시 기습 타격",
    cost: { food: 400, wood: 600, iron: 200, stone: 0 },
    cooldownSec: 35,
    structureKind: "AMBUSH_TRAP",
    structureName: "기좌 매복진",
    structureHp: 650,
    rangeTiles: 2,
    supplyRadius: 0,
    troopBonus: 0,
    resourceGrant: { food: 0, wood: 0, iron: 0, stone: 0 },
    activateChargeBoost: false,
    floatingColor: "#c084fc",
  },
  {
    id: "HEALER_FIELD_TENT",
    professionId: "HEALER",
    name: "야전 치료막사",
    icon: "⛺",
    shortDesc: "보급권 4칸 치료막사 설치 · 전 부대 병력 +300 회복",
    cost: { food: 900, wood: 500, iron: 0, stone: 0 },
    cooldownSec: 40,
    structureKind: "HEAL_TENT",
    structureName: "청낭 치료막사",
    structureHp: 850,
    rangeTiles: 0,
    supplyRadius: 4,
    troopBonus: 300,
    resourceGrant: { food: 0, wood: 0, iron: 0, stone: 0 },
    activateChargeBoost: false,
    floatingColor: "#34d399",
  },
  {
    id: "HEALER_ELIXIR",
    professionId: "HEALER",
    name: "연단 · 체력약",
    icon: "🧪",
    shortDesc: "금창약·체력약 제조 · 즉시 병력 +220 회복 & 중상 완화",
    cost: { food: 500, wood: 0, iron: 0, stone: 0 },
    cooldownSec: 30,
    structureKind: null,
    structureName: null,
    structureHp: 0,
    rangeTiles: 0,
    supplyRadius: 0,
    troopBonus: 220,
    resourceGrant: { food: 0, wood: 0, iron: 0, stone: 0 },
    activateChargeBoost: false,
    floatingColor: "#4ade80",
  },
  {
    id: "LOGISTICS_SUPPLY_DEPOT",
    professionId: "LOGISTICS",
    name: "치중영 건설",
    icon: "📦",
    shortDesc: "보급권 6칸 치중영 배치 · 식량·목재·철광·석재 +1,500 보급",
    cost: { food: 0, wood: 800, iron: 0, stone: 600 },
    cooldownSec: 45,
    structureKind: "SUPPLY_DEPOT",
    structureName: "병참 치중영",
    structureHp: 1000,
    rangeTiles: 0,
    supplyRadius: 6,
    troopBonus: 0,
    resourceGrant: { food: 1500, wood: 1500, iron: 1500, stone: 1500 },
    activateChargeBoost: false,
    floatingColor: "#fbbf24",
  },
  {
    id: "RANGER_STEALTH_RAID",
    professionId: "RANGER",
    name: "은신 기습",
    icon: "🐎",
    shortDesc: "돌진 가속 즉시 발동 · 후방 약탈로 식량·철광 +1,200 확보",
    cost: { food: 600, wood: 0, iron: 0, stone: 0 },
    cooldownSec: 35,
    structureKind: null,
    structureName: null,
    structureHp: 0,
    rangeTiles: 0,
    supplyRadius: 0,
    troopBonus: 0,
    resourceGrant: { food: 1200, wood: 0, iron: 1200, stone: 0 },
    activateChargeBoost: true,
    floatingColor: "#22d3ee",
  },
  {
    id: "VANGUARD_BANNER",
    professionId: "VANGUARD",
    name: "선봉 깃발",
    icon: "🚩",
    shortDesc: "전선 선봉 깃발 배치 · 주력 부대 예비병 +450 긴급 충원",
    cost: { food: 800, wood: 300, iron: 300, stone: 0 },
    cooldownSec: 40,
    structureKind: "VANGUARD_BANNER",
    structureName: "진군 선봉기",
    structureHp: 950,
    rangeTiles: 2,
    supplyRadius: 3,
    troopBonus: 450,
    resourceGrant: { food: 0, wood: 0, iron: 0, stone: 0 },
    activateChargeBoost: true,
    floatingColor: "#60a5fa",
  },
];

export function getFieldSkillsForProfession(
  professionId: SlgProfessionId | null | undefined
): ReadonlyArray<ProfessionFieldSkillSpec> {
  if (!professionId) return [];
  return PROFESSION_FIELD_SKILLS.filter((s) => s.professionId === professionId);
}

export interface CastFieldSkillResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly skill: ProfessionFieldSkillSpec;
  readonly resourceDelta: FieldSkillResourceCost;
  readonly spawnedStructure: TacticalStructureEntity | null;
  readonly troopBonus: number;
  readonly activateChargeBoost: boolean;
  readonly floatingText: string;
  readonly toastMessage: string;
}

export function castProfessionFieldSkill(params: {
  readonly professionId: SlgProfessionId | null;
  readonly skillId: ProfessionFieldSkillId;
  readonly targetQ: number;
  readonly targetR: number;
  readonly resources: FieldSkillResourceCost;
  readonly lastCastAtMs?: number;
  readonly nowMs: number;
  readonly originOffset?: number;
  readonly mapSize?: number;
  readonly occupiedCoords?: ReadonlySet<string>;
}): CastFieldSkillResult {
  const {
    professionId,
    skillId,
    targetQ,
    targetR,
    resources,
    lastCastAtMs = 0,
    nowMs,
    originOffset = 452,
    mapSize = 120,
    occupiedCoords,
  } = params;

  const skill = PROFESSION_FIELD_SKILLS.find((s) => s.id === skillId);
  if (!skill) {
    throw new Error(`Unknown profession field skill: ${skillId}`);
  }

  const zeroDelta: FieldSkillResourceCost = { food: 0, wood: 0, iron: 0, stone: 0 };

  if (!professionId || professionId !== skill.professionId) {
    return {
      ok: false,
      reason: "선택한 직업의 전용 전장 스킬이 아닙니다.",
      skill,
      resourceDelta: zeroDelta,
      spawnedStructure: null,
      troopBonus: 0,
      activateChargeBoost: false,
      floatingText: "",
      toastMessage: "해당 직업을 먼저 선택하세요.",
    };
  }

  if (targetQ < 0 || targetQ >= mapSize || targetR < 0 || targetR >= mapSize) {
    return {
      ok: false,
      reason: "유효한 120×120 맵 좌표가 아닙니다.",
      skill,
      resourceDelta: zeroDelta,
      spawnedStructure: null,
      troopBonus: 0,
      activateChargeBoost: false,
      floatingText: "",
      toastMessage: "맵 범위 밖 좌표에는 시전할 수 없습니다.",
    };
  }

  const elapsedMs = nowMs - lastCastAtMs;
  const cooldownMs = skill.cooldownSec * 1000;
  if (lastCastAtMs > 0 && elapsedMs < cooldownMs) {
    const remainSec = Math.ceil((cooldownMs - elapsedMs) / 1000);
    return {
      ok: false,
      reason: `재사용 대기 중 (${remainSec}초 남음)`,
      skill,
      resourceDelta: zeroDelta,
      spawnedStructure: null,
      troopBonus: 0,
      activateChargeBoost: false,
      floatingText: "",
      toastMessage: `${skill.name} 쿨타임 ${remainSec}초 남음`,
    };
  }

  if (
    resources.food < skill.cost.food ||
    resources.wood < skill.cost.wood ||
    resources.iron < skill.cost.iron ||
    resources.stone < skill.cost.stone
  ) {
    return {
      ok: false,
      reason: "시전 자원이 부족합니다.",
      skill,
      resourceDelta: zeroDelta,
      spawnedStructure: null,
      troopBonus: 0,
      activateChargeBoost: false,
      floatingText: "",
      toastMessage: `${skill.name} 시전 자원이 부족합니다.`,
    };
  }

  const resourceDelta: FieldSkillResourceCost = {
    food: skill.resourceGrant.food - skill.cost.food,
    wood: skill.resourceGrant.wood - skill.cost.wood,
    iron: skill.resourceGrant.iron - skill.cost.iron,
    stone: skill.resourceGrant.stone - skill.cost.stone,
  };

  let resolvedQ = targetQ;
  let resolvedR = targetR;
  if (skill.structureKind && occupiedCoords?.has(`${resolvedQ},${resolvedR}`)) {
    outer: for (let radius = 1; radius <= 3; radius += 1) {
      for (let dq = -radius; dq <= radius; dq += 1) {
        for (let dr = -radius; dr <= radius; dr += 1) {
          if (dq === 0 && dr === 0) continue;
          const cq = targetQ + dq;
          const cr = targetR + dr;
          if (cq < 0 || cq >= mapSize || cr < 0 || cr >= mapSize) continue;
          if (!occupiedCoords.has(`${cq},${cr}`)) {
            resolvedQ = cq;
            resolvedR = cr;
            break outer;
          }
        }
      }
    }
  }

  const spawnedStructure: TacticalStructureEntity | null =
    skill.structureKind && skill.structureName
      ? {
          id: `prof-${skill.id.toLowerCase()}-${nowMs}-${resolvedQ}-${resolvedR}`,
          kind: skill.structureKind,
          name: skill.structureName,
          gx: resolvedQ + originOffset,
          gz: resolvedR + originOffset,
          q: resolvedQ,
          r: resolvedR,
          hp: skill.structureHp,
          maxHp: skill.structureHp,
          owner: "MINE",
          rangeTiles: skill.rangeTiles,
          supplyRadius: skill.supplyRadius,
          rewardAmount: 600,
          ruleSummary: skill.shortDesc,
        }
      : null;

  return {
    ok: true,
    skill,
    resourceDelta,
    spawnedStructure,
    troopBonus: skill.troopBonus,
    activateChargeBoost: skill.activateChargeBoost,
    floatingText: `${skill.icon} ${skill.name}!`,
    toastMessage: `${skill.icon} (${resolvedQ},${resolvedR}) ${skill.name} 발동! ${skill.shortDesc}`,
  };
}
