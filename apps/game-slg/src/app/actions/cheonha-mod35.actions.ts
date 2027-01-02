"use server";

import { z } from "zod";
import { createGameContainer } from "@/application/composition-root";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import type { CityBurnStatus } from "@/domain/services/battlefield-structures";
import {
  evaluateCityBurnCapture,
  evaluateCityBurnDeclare,
  evaluateTacticalStructureResolution,
  hydrateCityBurnAndStructuresState,
  type CityBurnAndStructuresServerState,
} from "@/domain/services/cheonha-city-burn-and-structures-policy";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";
import type { ActionResult } from "./game.actions";

const ResolveStructureSchema = z.object({
  structureId: z.string().min(1).max(64),
  kind: z.enum(["KEYPOINT", "ARROW_TOWER", "CHEVAUX"]),
  name: z.string().min(1).max(64),
  rewardAmount: z.number().int().min(0).max(10_000),
});

const CityBurnSchema = z.object({
  cityId: z.string().min(1).max(64),
  cityName: z.string().min(1).max(64),
});

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "성지 연소·전술 구조물 처리 중 오류가 발생했습니다.";
}

/**
 * MOD-35A: 중립 요충지 점령 · 적 화살탑/거마 파괴 실서버 DB 영속화
 */
export async function resolveTacticalStructureAction(input: {
  readonly structureId: string;
  readonly kind: "KEYPOINT" | "ARROW_TOWER" | "CHEVAUX";
  readonly name: string;
  readonly rewardAmount: number;
}): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly state: CityBurnAndStructuresServerState;
    readonly heatDelta: number;
    readonly note: string;
  }>
> {
  try {
    const parsed = ResolveStructureSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "전술 구조물 요청이 올바르지 않습니다." };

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
      .select("buildings_json, food, wood, iron, stone")
      .eq("id", player.id)
      .maybeSingle();

    const prevBuildings =
      row?.buildings_json && typeof row.buildings_json === "object"
        ? ({ ...(row.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
        : {};

    const currentState = hydrateCityBurnAndStructuresState(prevBuildings.city_burn_and_structures);
    const evalRes = evaluateTacticalStructureResolution({
      state: currentState,
      structureId: parsed.data.structureId,
      kind: parsed.data.kind,
      name: parsed.data.name,
      rewardAmount: parsed.data.rewardAmount,
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const { error } = await db
      .schema("vertical_game")
      .from("players")
      .update({
        food: Number(row?.food ?? player.resources.food) + evalRes.foodGain,
        wood: Number(row?.wood ?? player.resources.wood) + evalRes.woodGain,
        iron: Number(row?.iron ?? player.resources.iron) + evalRes.ironGain,
        stone: Number(row?.stone ?? player.resources.stone) + evalRes.stoneGain,
        buildings_json: {
          ...prevBuildings,
          city_burn_and_structures: evalRes.nextState,
        },
      })
      .eq("id", player.id);

    if (error) return { ok: false, error: `전술 구조물 저장 실패: ${error.message}` };

    const freshSnapshot = await container.getWorldSnapshot.execute(actor.userId);
    return {
      ok: true,
      data: {
        snapshot: freshSnapshot,
        state: evalRes.nextState,
        heatDelta: evalRes.heatDelta,
        note: evalRes.note,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/**
 * MOD-35B: 성지 연소 30분 타임어택 선전포고 실서버 DB 영속화
 */
export async function declareCityBurnAction(input: {
  readonly cityId: string;
  readonly cityName: string;
}): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly status: CityBurnStatus;
    readonly note: string;
  }>
> {
  try {
    const parsed = CityBurnSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "성지 연소 선전포고 정보가 올바르지 않습니다." };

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

    const currentState = hydrateCityBurnAndStructuresState(prevBuildings.city_burn_and_structures);
    const evalRes = evaluateCityBurnDeclare({
      state: currentState,
      cityId: parsed.data.cityId,
      cityName: parsed.data.cityName,
      nowMs: Date.now(),
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const { error } = await db
      .schema("vertical_game")
      .from("players")
      .update({
        buildings_json: {
          ...prevBuildings,
          city_burn_and_structures: evalRes.nextState,
        },
      })
      .eq("id", player.id);

    if (error) return { ok: false, error: `성지 연소 선전포고 저장 실패: ${error.message}` };

    const freshSnapshot = await container.getWorldSnapshot.execute(actor.userId);
    return {
      ok: true,
      data: {
        snapshot: freshSnapshot,
        status: evalRes.status,
        note: evalRes.note,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/**
 * MOD-35C: 성지 연소 점령 확정 ([부흥의 시작] 버프/보상 vs [폐허]) 실서버 DB 영속화
 */
export async function completeCityBurnCaptureAction(input: {
  readonly cityId: string;
  readonly cityName: string;
}): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly status: CityBurnStatus;
    readonly note: string;
  }>
> {
  try {
    const parsed = CityBurnSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "성지 부흥 확정 요청이 올바르지 않습니다." };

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
      .select("buildings_json, merit_points, reserve_troops")
      .eq("id", player.id)
      .maybeSingle();

    const prevBuildings =
      row?.buildings_json && typeof row.buildings_json === "object"
        ? ({ ...(row.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
        : {};

    const currentState = hydrateCityBurnAndStructuresState(prevBuildings.city_burn_and_structures);
    const evalRes = evaluateCityBurnCapture({
      state: currentState,
      cityId: parsed.data.cityId,
      cityName: parsed.data.cityName,
      nowMs: Date.now(),
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const { error } = await db
      .schema("vertical_game")
      .from("players")
      .update({
        merit_points: Number(row?.merit_points ?? player.meritPoints ?? 0) + evalRes.meritGain,
        reserve_troops: Number(row?.reserve_troops ?? player.reserveTroops ?? 0) + evalRes.reserveTroopsGain,
        buildings_json: {
          ...prevBuildings,
          city_burn_and_structures: evalRes.nextState,
        },
      })
      .eq("id", player.id);

    if (error) return { ok: false, error: `성지 부흥 확정 저장 실패: ${error.message}` };

    const freshSnapshot = await container.getWorldSnapshot.execute(actor.userId);
    return {
      ok: true,
      data: {
        snapshot: freshSnapshot,
        status: evalRes.status,
        note: evalRes.note,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}
