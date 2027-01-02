import {
  createDefaultCosmeticsLoadout,
  sanitizeCosmeticsLoadout,
  type PlayerCosmeticsLoadout,
} from "./cosmetics-catalog";

/**
 * MOD-28: 《삼국지: 천하결전》 외형(치장) 로드아웃 실서버 DB 영속화 정책
 * - buildings_json.cosmetics_loadout 저장/복원 SSOT
 * - 주성 외관 · 행군 깃발 · 부대별 행군선 · 연참 이펙트를 카탈로그 SSOT 기준으로 정화
 */

export function hydrateServerCosmeticsLoadout(raw: unknown): PlayerCosmeticsLoadout {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return createDefaultCosmeticsLoadout();
  }
  return sanitizeCosmeticsLoadout(raw as Partial<PlayerCosmeticsLoadout>);
}

export function serializeServerCosmeticsLoadout(
  loadout: Partial<PlayerCosmeticsLoadout> | null | undefined
): PlayerCosmeticsLoadout {
  return sanitizeCosmeticsLoadout(loadout ?? undefined);
}
