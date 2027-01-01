/**
 * MOD-20: 《삼국지: 천하결전》 공식 S2 8대 고급 병종 진급(Lv.35 · 동전 5만) & 병종 정통(Lv.40 · 동전 3만) 실서버 DB 영속화 SSOT
 * - 100% 결정론적 순수 TypeScript
 */

import type { TroopType } from "../value-objects/troop-type";
import {
  ADVANCED_TROOP_UNLOCK,
  OFFICIAL_ADVANCED_TROOPS,
  OFFICIAL_COMMON_MASTERIES,
  type AdvancedTroopSpec,
} from "./cheongyeol-advanced-troops";

export interface SquadAdvancedTroopRecord {
  readonly advancedTroopId: string;
  readonly masteryName: string | null;
  readonly promotedAtMs: number;
}

export type PlayerAdvancedTroopsBySquad = Readonly<Record<string, SquadAdvancedTroopRecord>>;

const VALID_ADV_BY_ID = new Map<string, AdvancedTroopSpec>(
  OFFICIAL_ADVANCED_TROOPS.map((spec) => [spec.id, spec])
);

export function hydrateAdvancedTroopsBySquad(raw: unknown): PlayerAdvancedTroopsBySquad {
  if (!raw || typeof raw !== "object") return {};
  const result: Record<string, SquadAdvancedTroopRecord> = {};
  for (const [squadId, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!val || typeof val !== "object") continue;
    const r = val as Record<string, unknown>;
    if (typeof r.advancedTroopId !== "string" || !VALID_ADV_BY_ID.has(r.advancedTroopId)) continue;
    result[squadId] = {
      advancedTroopId: r.advancedTroopId,
      masteryName: typeof r.masteryName === "string" && r.masteryName.length > 0 ? r.masteryName : null,
      promotedAtMs: Number.isFinite(Number(r.promotedAtMs)) ? Math.round(Number(r.promotedAtMs)) : 0,
    };
  }
  return result;
}

export function getAllowedMasteriesForAdvancedTroop(advancedTroopId: string): ReadonlyArray<string> {
  const spec = VALID_ADV_BY_ID.get(advancedTroopId);
  if (!spec) return [];
  const common = OFFICIAL_COMMON_MASTERIES.find((c) => c.baseTroop === spec.baseTroop);
  return [spec.exclusiveMastery, ...(common ? common.commonMasteries : [])];
}

export function evaluateSquadAdvancedTroopPromotion(params: {
  readonly baseTroop: TroopType;
  readonly advancedTroopId: string;
  readonly maxGeneralLevel: number;
  readonly goldBalance: number;
  readonly existing: SquadAdvancedTroopRecord | null;
}):
  | { readonly ok: true; readonly spec: AdvancedTroopSpec; readonly goldCost: number }
  | { readonly ok: false; readonly reason: string } {
  const spec = VALID_ADV_BY_ID.get(params.advancedTroopId);
  if (!spec) return { ok: false, reason: "존재하지 않는 고급 병종입니다." };
  if (params.baseTroop === "SIEGE" || spec.baseTroop !== params.baseTroop) {
    return {
      ok: false,
      reason: `현재 부대 병종과 일치하는 고급 병종(${spec.baseTroop})만 진급할 수 있습니다.`,
    };
  }
  if (params.existing?.advancedTroopId === spec.id) {
    return { ok: false, reason: `이미 [${spec.name}]으로 진급 완료된 부대입니다.` };
  }
  if (params.maxGeneralLevel < ADVANCED_TROOP_UNLOCK.promotionMinLevel) {
    return {
      ok: false,
      reason: `고급 병종 진급에는 부대 내 최고 무장 Lv.${ADVANCED_TROOP_UNLOCK.promotionMinLevel} 이상이 필요합니다 (현재 Lv.${params.maxGeneralLevel}).`,
    };
  }
  const goldCost = ADVANCED_TROOP_UNLOCK.promotionCopperCost;
  if (params.goldBalance < goldCost) {
    return {
      ok: false,
      reason: `동전(금화)이 부족합니다 (필요 ${goldCost.toLocaleString()} / 보유 ${params.goldBalance.toLocaleString()}).`,
    };
  }
  return { ok: true, spec, goldCost };
}

export function evaluateSquadTroopMasteryEquip(params: {
  readonly existing: SquadAdvancedTroopRecord | null;
  readonly masteryName: string;
  readonly maxGeneralLevel: number;
  readonly goldBalance: number;
}):
  | { readonly ok: true; readonly goldCost: number }
  | { readonly ok: false; readonly reason: string } {
  if (!params.existing) {
    return { ok: false, reason: "먼저 고급 병종 진급(Lv.35+)을 완료해야 병종 정통을 장착할 수 있습니다." };
  }
  const allowed = getAllowedMasteriesForAdvancedTroop(params.existing.advancedTroopId);
  if (!allowed.includes(params.masteryName)) {
    return { ok: false, reason: "현재 진급한 고급 병종에서 사용할 수 없는 병종 정통입니다." };
  }
  if (params.existing.masteryName === params.masteryName) {
    return { ok: false, reason: `이미 [${params.masteryName}] 정통이 장착되어 있습니다.` };
  }
  if (params.maxGeneralLevel < ADVANCED_TROOP_UNLOCK.masteryMinLevel) {
    return {
      ok: false,
      reason: `병종 정통 장착에는 부대 내 최고 무장 Lv.${ADVANCED_TROOP_UNLOCK.masteryMinLevel} 이상이 필요합니다 (현재 Lv.${params.maxGeneralLevel}).`,
    };
  }
  const goldCost = ADVANCED_TROOP_UNLOCK.masteryCopperCost;
  if (params.goldBalance < goldCost) {
    return {
      ok: false,
      reason: `동전(금화)이 부족합니다 (필요 ${goldCost.toLocaleString()} / 보유 ${params.goldBalance.toLocaleString()}).`,
    };
  }
  return { ok: true, goldCost };
}
