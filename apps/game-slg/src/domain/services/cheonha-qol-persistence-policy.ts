import {
  DEFAULT_GACHA_RECRUIT_SETTINGS,
  type GachaRecruitSettings,
} from "./gacha-reveal-choreography";
import type { ScheduledSiegeReservation } from "./scheduled-siege-policy";

/**
 * MOD-24: 《삼국지: 천하결전》 타일별 예약 공성 타이머 & 모집 주점 자동 분해/중복 승급 설정 실서버 DB 영속화 정책
 * - buildings_json.scheduled_tile_sieges
 * - buildings_json.gacha_recruit_settings
 */

export const MAX_SCHEDULED_TILE_SIEGES = 10;

export type ScheduledTileSiegesMap = Readonly<Record<string, ScheduledSiegeReservation>>;

export function hydrateScheduledTileSieges(raw: unknown): ScheduledTileSiegesMap {
  if (!raw || typeof raw !== "object") return {};
  const result: Record<string, ScheduledSiegeReservation> = {};
  let count = 0;
  for (const [key, entry] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= MAX_SCHEDULED_TILE_SIEGES) break;
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as Record<string, unknown>;
    if (
      typeof obj.id !== "string" ||
      typeof obj.squadId !== "string" ||
      typeof obj.targetQ !== "number" ||
      typeof obj.targetR !== "number" ||
      typeof obj.launchAtMs !== "number"
    ) {
      continue;
    }
    result[key] = {
      id: obj.id,
      targetQ: Math.trunc(obj.targetQ),
      targetR: Math.trunc(obj.targetR),
      targetLabel: typeof obj.targetLabel === "string" ? obj.targetLabel : key,
      squadId: obj.squadId,
      squadName: typeof obj.squadName === "string" ? obj.squadName : "부대",
      launchAtMs: Math.trunc(obj.launchAtMs),
      autoReturn: Boolean(obj.autoReturn),
      onRoad: Boolean(obj.onRoad),
      distanceTiles: Math.max(1, Math.trunc(Number(obj.distanceTiles ?? 1) || 1)),
      routeLabel: typeof obj.routeLabel === "string" ? obj.routeLabel : "직행",
      requiredStamina: Math.max(0, Math.trunc(Number(obj.requiredStamina ?? 15) || 0)),
    };
    count += 1;
  }
  return result;
}

export function upsertScheduledTileSiege(
  map: ScheduledTileSiegesMap,
  tileKey: string,
  reservation: ScheduledSiegeReservation
):
  | { readonly ok: false; readonly reason: string }
  | { readonly ok: true; readonly nextMap: ScheduledTileSiegesMap } {
  const existingKeys = Object.keys(map);
  if (!map[tileKey] && existingKeys.length >= MAX_SCHEDULED_TILE_SIEGES) {
    return {
      ok: false,
      reason: `타일 예약 공성은 최대 ${MAX_SCHEDULED_TILE_SIEGES}건까지 동시 등록할 수 있습니다.`,
    };
  }
  return {
    ok: true,
    nextMap: {
      ...map,
      [tileKey]: reservation,
    },
  };
}

export function removeScheduledTileSiege(
  map: ScheduledTileSiegesMap,
  tileKey: string
): ScheduledTileSiegesMap {
  if (!(tileKey in map)) return map;
  const next: Record<string, ScheduledSiegeReservation> = { ...map };
  delete next[tileKey];
  return next;
}

export function hydrateGachaRecruitSettings(raw: unknown): GachaRecruitSettings {
  if (!raw || typeof raw !== "object") {
    return DEFAULT_GACHA_RECRUIT_SETTINGS;
  }
  const obj = raw as Record<string, unknown>;
  return {
    autoDismantle3Star: Boolean(obj.autoDismantle3Star),
    autoDismantle4Star: Boolean(obj.autoDismantle4Star),
    autoPromoteDuplicates:
      typeof obj.autoPromoteDuplicates === "boolean"
        ? obj.autoPromoteDuplicates
        : DEFAULT_GACHA_RECRUIT_SETTINGS.autoPromoteDuplicates,
  };
}
