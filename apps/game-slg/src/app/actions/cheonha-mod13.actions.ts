"use server";

import { z } from "zod";
import { createGameContainer } from "@/application/composition-root";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import {
  evaluateAllianceCityBuildingConstruct,
  evaluateAllianceStratagemUse,
  resolveOfficialCityLevelFromTier,
  type PlayerAllianceStratagemsState,
} from "@/domain/services/cheonha-alliance-stratagem-and-buildings-policy";
import type { AllianceCityBuildingId } from "@/domain/services/cheongyeol-alliance-buildings";
import type { AllianceStratagemId } from "@/domain/services/operations-and-events-policy";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";
import type { ActionResult } from "./game.actions";

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "요청 처리 중 오류가 발생했습니다.";
}

const ALLIANCE_STRATAGEM_IDS = ["AMBUSH", "FIRE_ATTACK", "CUT_SUPPLY", "RAPID_MARCH"] as const;
const ALLIANCE_CITY_BUILDING_IDS = [
  "WORKSHOP",
  "OFFICE",
  "CAMP_BARRACKS",
  "WAREHOUSE",
  "IRONWORKS",
  "MASONRY",
  "GARRISON_HQ",
  "TRAINING_GROUND",
  "AGRICULTURE_MINISTRY",
  "MINT",
  "ACADEMY",
  "ALTAR",
] as const;

/**
 * MOD-13: 동맹 계책 4종(매복·화공·군량차단·신속행군) 실서버 DB 발동
 */
export async function useAllianceStratagemAction(input: {
  readonly stratagemId: AllianceStratagemId;
  readonly targetKey: string;
  readonly targetLabel: string;
}): Promise<ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly note: string }>> {
  try {
    const parsed = z
      .object({
        stratagemId: z.enum(ALLIANCE_STRATAGEM_IDS),
        targetKey: z.string().min(1).max(80),
        targetLabel: z.string().min(1).max(80),
      })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "동맹 계책 입력값이 올바르지 않습니다." };

    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    const snapshot = await container.getWorldSnapshot.execute(actor.userId);
    const player = snapshot.myPlayer;
    if (!player) return { ok: false, error: "군주 정보를 찾을 수 없습니다." };

    const db = getGameAdminClient();
    const { data: playerRow } = await db
      .schema("vertical_game")
      .from("players")
      .select("buildings_json, merit_points")
      .eq("id", player.id)
      .maybeSingle();

    const prevBuildings =
      playerRow?.buildings_json && typeof playerRow.buildings_json === "object"
        ? ({ ...(playerRow.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
        : {};
    const prevState =
      prevBuildings.alliance_stratagems && typeof prevBuildings.alliance_stratagems === "object"
        ? (prevBuildings.alliance_stratagems as PlayerAllianceStratagemsState)
        : null;
    const curMerit = Number(playerRow?.merit_points ?? player.meritPoints ?? 0);

    const evalRes = evaluateAllianceStratagemUse({
      hasAlliance: Boolean(player.allianceId),
      stratagemId: parsed.data.stratagemId,
      targetKey: parsed.data.targetKey,
      targetLabel: parsed.data.targetLabel,
      currentMerit: curMerit,
      state: prevState,
      nowMs: Date.now(),
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    await db
      .schema("vertical_game")
      .from("players")
      .update({
        merit_points: Math.max(0, Math.floor(curMerit - evalRes.costMerit)),
        buildings_json: {
          ...prevBuildings,
          alliance_stratagems: evalRes.nextState,
        },
      })
      .eq("id", player.id);

    const fresh = await container.getWorldSnapshot.execute(actor.userId);
    return { ok: true, data: { snapshot: fresh, note: evalRes.note } };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/**
 * MOD-13: 동맹 점령 성지 12종 건물 건설 실서버 DB 영속화
 */
export async function constructAllianceCityBuildingAction(input: {
  readonly cityId: string;
  readonly buildingId: AllianceCityBuildingId;
}): Promise<ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly note: string }>> {
  try {
    const parsed = z
      .object({
        cityId: z.string().min(1).max(80),
        buildingId: z.enum(ALLIANCE_CITY_BUILDING_IDS),
      })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "성지 건물 건설 입력값이 올바르지 않습니다." };

    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    const snapshot = await container.getWorldSnapshot.execute(actor.userId);
    const player = snapshot.myPlayer;
    if (!player) return { ok: false, error: "군주 정보를 찾을 수 없습니다." };
    if (!player.allianceId) return { ok: false, error: "동맹 소속 상태에서만 성지 건물을 건설할 수 있습니다." };

    const city = snapshot.cities.find(
      (c) => c.id === parsed.data.cityId && c.ownerAllianceId === player.allianceId
    );
    if (!city) return { ok: false, error: "우리 동맹이 점령 중인 성지에서만 건물을 건설할 수 있습니다." };

    const db = getGameAdminClient();
    const { data: playerRow } = await db
      .schema("vertical_game")
      .from("players")
      .select("buildings_json, gold")
      .eq("id", player.id)
      .maybeSingle();

    const prevBuildings =
      playerRow?.buildings_json && typeof playerRow.buildings_json === "object"
        ? ({ ...(playerRow.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
        : {};
    const prevCityBuildings =
      prevBuildings.alliance_city_buildings &&
      typeof prevBuildings.alliance_city_buildings === "object"
        ? ({
            ...(prevBuildings.alliance_city_buildings as Record<string, AllianceCityBuildingId[]>),
          } as Record<string, AllianceCityBuildingId[]>)
        : {};

    const existingIds = Array.isArray(prevCityBuildings[city.id]) ? prevCityBuildings[city.id]! : [];
    const { cityLevel, isLuoyang } = resolveOfficialCityLevelFromTier(city.tier, city.name);
    const curGold = Number(playerRow?.gold ?? player.resources.gold ?? 0);

    const evalRes = evaluateAllianceCityBuildingConstruct({
      cityLevel,
      isLuoyang,
      buildingId: parsed.data.buildingId,
      existingBuildingIds: existingIds,
      currentGold: curGold,
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    await db
      .schema("vertical_game")
      .from("players")
      .update({
        gold: Math.max(0, Math.floor(curGold - evalRes.goldCost)),
        buildings_json: {
          ...prevBuildings,
          alliance_city_buildings: {
            ...prevCityBuildings,
            [city.id]: evalRes.nextBuildingIds,
          },
        },
      })
      .eq("id", player.id);

    const fresh = await container.getWorldSnapshot.execute(actor.userId);
    return {
      ok: true,
      data: {
        snapshot: fresh,
        note: `[${city.name}] ${evalRes.note}`,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}
