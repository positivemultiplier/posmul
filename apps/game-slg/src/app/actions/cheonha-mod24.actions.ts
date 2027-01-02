"use server";

import { z } from "zod";
import { createGameContainer } from "@/application/composition-root";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import {
  hydrateGachaRecruitSettings,
  hydrateScheduledTileSieges,
  removeScheduledTileSiege,
  upsertScheduledTileSiege,
  type ScheduledTileSiegesMap,
} from "@/domain/services/cheonha-qol-persistence-policy";
import type { GachaRecruitSettings } from "@/domain/services/gacha-reveal-choreography";
import type { ScheduledSiegeReservation } from "@/domain/services/scheduled-siege-policy";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";
import type { ActionResult } from "./game.actions";

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "편의 설정 저장 중 오류가 발생했습니다.";
}

const reservationSchema = z.object({
  id: z.string().min(1).max(120),
  targetQ: z.number().int(),
  targetR: z.number().int(),
  targetLabel: z.string().min(1).max(80),
  squadId: z.string().min(1).max(80),
  squadName: z.string().min(1).max(80),
  launchAtMs: z.number().int(),
  autoReturn: z.boolean(),
  onRoad: z.boolean(),
  distanceTiles: z.number().int().min(1).max(500),
  routeLabel: z.string().min(1).max(80),
  requiredStamina: z.number().int().min(0).max(240),
});

/**
 * MOD-24: 월드맵 타일별 예약 공성 타이머 등록/갱신 실서버 DB 영속화
 */
export async function saveScheduledTileSiegeAction(input: {
  readonly tileKey: string;
  readonly reservation: ScheduledSiegeReservation;
}): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly map: ScheduledTileSiegesMap;
  }>
> {
  try {
    const parsed = z
      .object({
        tileKey: z.string().min(1).max(40),
        reservation: reservationSchema,
      })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "예약 공성 입력값이 올바르지 않습니다." };

    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };

    const snapshot = await container.getWorldSnapshot.execute(actor.userId);
    const player = snapshot.myPlayer;
    if (!player) return { ok: false, error: "군주 정보를 찾을 수 없습니다." };

    const db = getGameAdminClient();
    const { data: row } = await db
      .schema("vertical_game")
      .from("players")
      .select("buildings_json")
      .eq("id", player.id)
      .maybeSingle();

    const prevBuildings =
      row?.buildings_json && typeof row.buildings_json === "object"
        ? ({ ...(row.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
        : {};
    const currentMap = hydrateScheduledTileSieges(prevBuildings.scheduled_tile_sieges);
    const evalRes = upsertScheduledTileSiege(currentMap, parsed.data.tileKey, parsed.data.reservation);
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const { error } = await db
      .schema("vertical_game")
      .from("players")
      .update({
        buildings_json: {
          ...prevBuildings,
          scheduled_tile_sieges: evalRes.nextMap,
        },
      })
      .eq("id", player.id);
    if (error) return { ok: false, error: `예약 공성 저장 실패: ${error.message}` };

    const freshSnapshot = await container.getWorldSnapshot.execute(actor.userId);
    return { ok: true, data: { snapshot: freshSnapshot, map: evalRes.nextMap } };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/**
 * MOD-24: 월드맵 타일별 예약 공성 취소/완료 정리 실서버 DB 영속화
 */
export async function cancelScheduledTileSiegeAction(input: {
  readonly tileKey: string;
}): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly map: ScheduledTileSiegesMap;
  }>
> {
  try {
    const parsed = z.object({ tileKey: z.string().min(1).max(40) }).safeParse(input);
    if (!parsed.success) return { ok: false, error: "타일 키가 올바르지 않습니다." };

    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };

    const snapshot = await container.getWorldSnapshot.execute(actor.userId);
    const player = snapshot.myPlayer;
    if (!player) return { ok: false, error: "군주 정보를 찾을 수 없습니다." };

    const db = getGameAdminClient();
    const { data: row } = await db
      .schema("vertical_game")
      .from("players")
      .select("buildings_json")
      .eq("id", player.id)
      .maybeSingle();

    const prevBuildings =
      row?.buildings_json && typeof row.buildings_json === "object"
        ? ({ ...(row.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
        : {};
    const currentMap = hydrateScheduledTileSieges(prevBuildings.scheduled_tile_sieges);
    const nextMap = removeScheduledTileSiege(currentMap, parsed.data.tileKey);

    const { error } = await db
      .schema("vertical_game")
      .from("players")
      .update({
        buildings_json: {
          ...prevBuildings,
          scheduled_tile_sieges: nextMap,
        },
      })
      .eq("id", player.id);
    if (error) return { ok: false, error: `예약 공성 취소 실패: ${error.message}` };

    const freshSnapshot = await container.getWorldSnapshot.execute(actor.userId);
    return { ok: true, data: { snapshot: freshSnapshot, map: nextMap } };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/**
 * MOD-24: 모집 주점 3★/4★ 자동 분해 & 중복 장수 자동 승급 설정 실서버 DB 영속화
 */
export async function saveGachaRecruitSettingsAction(
  input: GachaRecruitSettings
): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly settings: GachaRecruitSettings;
  }>
> {
  try {
    const parsed = z
      .object({
        autoDismantle3Star: z.boolean(),
        autoDismantle4Star: z.boolean(),
        autoPromoteDuplicates: z.boolean(),
      })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "모집 설정 입력값이 올바르지 않습니다." };

    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };

    const snapshot = await container.getWorldSnapshot.execute(actor.userId);
    const player = snapshot.myPlayer;
    if (!player) return { ok: false, error: "군주 정보를 찾을 수 없습니다." };

    const db = getGameAdminClient();
    const { data: row } = await db
      .schema("vertical_game")
      .from("players")
      .select("buildings_json")
      .eq("id", player.id)
      .maybeSingle();

    const prevBuildings =
      row?.buildings_json && typeof row.buildings_json === "object"
        ? ({ ...(row.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
        : {};
    const sanitized = hydrateGachaRecruitSettings(parsed.data);

    const { error } = await db
      .schema("vertical_game")
      .from("players")
      .update({
        buildings_json: {
          ...prevBuildings,
          gacha_recruit_settings: sanitized,
        },
      })
      .eq("id", player.id);
    if (error) return { ok: false, error: `모집 설정 저장 실패: ${error.message}` };

    const freshSnapshot = await container.getWorldSnapshot.execute(actor.userId);
    return { ok: true, data: { snapshot: freshSnapshot, settings: sanitized } };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}
