/**
 * MOD-17: 《삼국지: 천하결전》 내성 6대 건물 실시간 건설 큐 & 월드맵 NPC 성채 공성 대영·선전포고 실서버 DB 영속화 SSOT
 * - 100% 결정론적 순수 TypeScript
 */

import type { ActiveCastleUpgrade, CastleSixBuildingKey } from "./castle-buildings-policy";
import {
  sweepExpiredSiegeFoundations,
  type WorldSiegeCampState,
} from "./npc-city-siege-camp.service";

const VALID_CASTLE_BUILDING_KEYS = new Set<string>([
  "main_hall",
  "barracks",
  "warehouse",
  "farm",
  "academy",
  "market",
]);

export const MAX_PERSISTED_SIEGE_CAMPS = 40;

export function hydrateLiveCastleUpgrade(raw: unknown): ActiveCastleUpgrade | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.buildingKey !== "string" || !VALID_CASTLE_BUILDING_KEYS.has(r.buildingKey)) {
    return null;
  }
  const fromLevel = Number(r.fromLevel);
  const targetLevel = Number(r.targetLevel);
  const startedAtMs = Number(r.startedAtMs);
  const endsAtMs = Number(r.endsAtMs);
  if (
    !Number.isFinite(fromLevel) ||
    !Number.isFinite(targetLevel) ||
    !Number.isFinite(startedAtMs) ||
    !Number.isFinite(endsAtMs) ||
    targetLevel <= fromLevel
  ) {
    return null;
  }
  return {
    buildingKey: r.buildingKey as CastleSixBuildingKey,
    fromLevel: Math.max(0, Math.round(fromLevel)),
    targetLevel: Math.max(1, Math.round(targetLevel)),
    startedAtMs: Math.round(startedAtMs),
    endsAtMs: Math.round(endsAtMs),
  };
}

export function hydrateWorldSiegeCamps(
  raw: unknown,
  nowMs: number = Date.now()
): Record<string, WorldSiegeCampState> {
  if (!raw || typeof raw !== "object") return {};
  const entries = Object.entries(raw as Record<string, unknown>);
  const cleaned: Record<string, WorldSiegeCampState> = {};
  let count = 0;
  for (const [id, val] of entries) {
    if (count >= MAX_PERSISTED_SIEGE_CAMPS) break;
    if (!val || typeof val !== "object") continue;
    const obj = val as Partial<WorldSiegeCampState>;
    if (
      typeof obj.id !== "string" ||
      typeof obj.cityId !== "string" ||
      typeof obj.q !== "number" ||
      typeof obj.r !== "number" ||
      typeof obj.phase !== "string"
    ) {
      continue;
    }
    cleaned[id] = obj as WorldSiegeCampState;
    count += 1;
  }
  return sweepExpiredSiegeFoundations(cleaned, nowMs).next;
}

export function upsertWorldSiegeCampMap(
  current: Record<string, WorldSiegeCampState>,
  nextCamp: WorldSiegeCampState,
  nowMs: number = Date.now()
): Record<string, WorldSiegeCampState> {
  const merged: Record<string, WorldSiegeCampState> = {
    ...current,
    [nextCamp.id]: nextCamp,
  };
  const swept = sweepExpiredSiegeFoundations(merged, nowMs).next;
  const keys = Object.keys(swept);
  if (keys.length <= MAX_PERSISTED_SIEGE_CAMPS) return swept;

  const trimmed: Record<string, WorldSiegeCampState> = {};
  for (const key of keys.slice(-MAX_PERSISTED_SIEGE_CAMPS)) {
    const val = swept[key];
    if (val) trimmed[key] = val;
  }
  return trimmed;
}
