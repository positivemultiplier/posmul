/**
 * 《삼국지: 천하결전》 MOD-15 대장간(제련·연속제련·연마) & 말 시장(상마·번식) 실서버 상태 정책 (SSOT)
 * - 외부 의존성 0 (순수 함수)
 */

import {
  EXCLUSIVE_GEAR_SKILLS,
  GEAR_EFFECTS,
  type ForgedGearItem,
} from "./cheongyeol-equipment-horses";

export const FORGE_MATERIAL_BUNDLE_GOLD_COST = 300;

export type ForgeMaterialBundleId = "IRON_SAND" | "POLISH_STONE" | "HORSE_TOKEN";

export interface PlayerForgeAndStableState {
  readonly gearList: ReadonlyArray<ForgedGearItem>;
  readonly stable: ReadonlyArray<ForgedGearItem>;
  readonly ironSand: number;
  readonly polishStone: number;
  readonly horseTokens: number;
  readonly masterLevel: number;
  readonly rollCount: number;
}

export function createDefaultForgeAndStableState(): PlayerForgeAndStableState {
  return {
    gearList: [
      {
        id: "eq-qinglong-1",
        name: "청룡언월도",
        slot: "WEAPON",
        rarity: "PEERLESS",
        baseStatLabel: "무력",
        baseStatValue: 22,
        specialSkill: EXCLUSIVE_GEAR_SKILLS[1]!, // 무성 (관우 전용)
        effect: GEAR_EFFECTS[0]!, // 연마
        isCarryover: false,
      },
      {
        id: "eq-goldarmor-1",
        name: "황금중갑",
        slot: "ARMOR",
        rarity: "LEGENDARY",
        baseStatLabel: "통솔",
        baseStatValue: 18,
        specialSkill: EXCLUSIVE_GEAR_SKILLS[0]!, // 반석
        effect: GEAR_EFFECTS[7]!, // 철벽
        isCarryover: false,
      },
    ],
    stable: [],
    ironSand: 12,
    polishStone: 10,
    horseTokens: 6,
    masterLevel: 8,
    rollCount: 1,
  };
}

export function hydrateForgeAndStableState(raw: unknown): PlayerForgeAndStableState {
  const def = createDefaultForgeAndStableState();
  if (!raw || typeof raw !== "object") return def;
  const r = raw as Partial<PlayerForgeAndStableState>;
  return {
    gearList: Array.isArray(r.gearList) && r.gearList.length > 0 ? r.gearList : def.gearList,
    stable: Array.isArray(r.stable) ? r.stable : [],
    ironSand: typeof r.ironSand === "number" && Number.isFinite(r.ironSand) ? Math.max(0, Math.floor(r.ironSand)) : def.ironSand,
    polishStone: typeof r.polishStone === "number" && Number.isFinite(r.polishStone) ? Math.max(0, Math.floor(r.polishStone)) : def.polishStone,
    horseTokens: typeof r.horseTokens === "number" && Number.isFinite(r.horseTokens) ? Math.max(0, Math.floor(r.horseTokens)) : def.horseTokens,
    masterLevel: typeof r.masterLevel === "number" && Number.isFinite(r.masterLevel) ? Math.max(1, Math.min(10, Math.floor(r.masterLevel))) : def.masterLevel,
    rollCount: typeof r.rollCount === "number" && Number.isFinite(r.rollCount) ? Math.max(1, Math.floor(r.rollCount)) : def.rollCount,
  };
}

export function evaluateBuyForgeMaterialBundle(params: {
  readonly bundle: ForgeMaterialBundleId;
  readonly currentGold: number;
  readonly state: PlayerForgeAndStableState;
}):
  | {
      readonly ok: true;
      readonly goldCost: number;
      readonly nextState: PlayerForgeAndStableState;
      readonly note: string;
    }
  | { readonly ok: false; readonly reason: string } {
  if (params.currentGold < FORGE_MATERIAL_BUNDLE_GOLD_COST) {
    return {
      ok: false,
      reason: `동전이 부족합니다. (필요 ${FORGE_MATERIAL_BUNDLE_GOLD_COST} / 보유 ${params.currentGold})`,
    };
  }
  if (params.bundle === "IRON_SAND") {
    return {
      ok: true,
      goldCost: FORGE_MATERIAL_BUNDLE_GOLD_COST,
      nextState: { ...params.state, ironSand: params.state.ironSand + 5 },
      note: "철영사 +5개를 보충했습니다. (-300동전)",
    };
  }
  if (params.bundle === "POLISH_STONE") {
    return {
      ok: true,
      goldCost: FORGE_MATERIAL_BUNDLE_GOLD_COST,
      nextState: { ...params.state, polishStone: params.state.polishStone + 5 },
      note: "연마석 +5개를 보충했습니다. (-300동전)",
    };
  }
  return {
    ok: true,
    goldCost: FORGE_MATERIAL_BUNDLE_GOLD_COST,
    nextState: { ...params.state, horseTokens: params.state.horseTokens + 3 },
    note: "상마령 +3개를 보충했습니다. (-300동전)",
  };
}
