"use server";

import { z } from "zod";
import { createGameContainer } from "@/application/composition-root";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import {
  evaluateAllianceCityReward,
  evaluateAllianceDailyStipend,
} from "@/domain/services/cheonha-alliance-benefits-policy";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";
import type { ActionResult } from "./game.actions";

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "동맹 혜택 요청 처리 중 오류가 발생했습니다.";
}

/**
 * MOD-11: 실서버 DB 영속 동맹 일일 봉록(세금) 수령
 */
export async function claimAllianceDailyStipendAction(): Promise<
  ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly note: string }>
> {
  try {
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    const snapshot = await container.getWorldSnapshot.execute(actor.userId);
    const player = snapshot.myPlayer;
    if (!player) return { ok: false, error: "군주 정보를 찾을 수 없습니다." };
    if (!player.allianceId) return { ok: false, error: "동맹 가입 후 일일 봉록을 수령할 수 있습니다." };

    const db = getGameAdminClient();
    const { data: playerRow } = await db
      .schema("vertical_game")
      .from("players")
      .select("buildings_json, food, wood, iron, stone, gold, storage_cap")
      .eq("id", player.id)
      .maybeSingle();

    const prevBuildings =
      playerRow?.buildings_json && typeof playerRow.buildings_json === "object"
        ? ({ ...(playerRow.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
        : {};
    const prevBenefits =
      prevBuildings.alliance_benefits && typeof prevBuildings.alliance_benefits === "object"
        ? (prevBuildings.alliance_benefits as {
            lastStipendDayKey?: string | null;
            claimedCityRewardIds?: string[];
          })
        : {};

    const todayKey = new Date().toISOString().slice(0, 10);
    const allianceCities = snapshot.cities.filter((c) => c.ownerAllianceId === player.allianceId);
    const spec = evaluateAllianceDailyStipend({
      inAlliance: true,
      allianceCities,
      lastStipendDayKey: prevBenefits.lastStipendDayKey,
      todayKey,
    });
    if (!spec.canClaim) return { ok: false, error: "오늘 동맹 일일 봉록을 이미 수령했습니다." };

    const cap = Math.max(50000, Number(playerRow?.storage_cap ?? player.storageCap ?? 50000));
    const addCap = (cur: unknown, delta: number) => Math.min(cap, Math.floor(Number(cur ?? 0) + delta));

    const { error } = await db
      .schema("vertical_game")
      .from("players")
      .update({
        food: addCap(playerRow?.food ?? player.resources.food, spec.resourceEach),
        wood: addCap(playerRow?.wood ?? player.resources.wood, spec.resourceEach),
        iron: addCap(playerRow?.iron ?? player.resources.iron, spec.resourceEach),
        stone: addCap(playerRow?.stone ?? player.resources.stone, spec.resourceEach),
        gold: Math.floor(Number(playerRow?.gold ?? player.resources.gold) + spec.goldReward),
        buildings_json: {
          ...prevBuildings,
          alliance_benefits: {
            ...prevBenefits,
            lastStipendDayKey: todayKey,
          },
        },
      })
      .eq("id", player.id);
    if (error) return { ok: false, error: `일일 봉록 DB 반영 실패: ${error.message}` };

    const fresh = await container.getWorldSnapshot.execute(actor.userId);
    return {
      ok: true,
      data: {
        snapshot: fresh,
        note: `동맹 일일 봉록 수령 완료! (${spec.summaryLabel})`,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/**
 * MOD-11: 실서버 DB 영속 동맹 점령 성지 기념/공성 참여 보상 수령 (성지별 1회)
 */
export async function claimAllianceCityRewardAction(input: {
  readonly cityId: string;
}): Promise<ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly note: string }>> {
  try {
    const parsed = z.object({ cityId: z.string().min(1).max(80) }).safeParse(input);
    if (!parsed.success) return { ok: false, error: "성지 ID가 올바르지 않습니다." };

    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    const snapshot = await container.getWorldSnapshot.execute(actor.userId);
    const player = snapshot.myPlayer;
    if (!player || !player.allianceId) {
      return { ok: false, error: "동맹 소속 군주만 성지 점령 보상을 수령할 수 있습니다." };
    }

    const city = snapshot.cities.find((c) => c.id === parsed.data.cityId);
    if (!city) return { ok: false, error: "대상 성지를 찾을 수 없습니다." };

    const db = getGameAdminClient();
    const { data: playerRow } = await db
      .schema("vertical_game")
      .from("players")
      .select("buildings_json, gold, merit_points")
      .eq("id", player.id)
      .maybeSingle();

    const prevBuildings =
      playerRow?.buildings_json && typeof playerRow.buildings_json === "object"
        ? ({ ...(playerRow.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
        : {};
    const prevBenefits =
      prevBuildings.alliance_benefits && typeof prevBuildings.alliance_benefits === "object"
        ? (prevBuildings.alliance_benefits as {
            lastStipendDayKey?: string | null;
            claimedCityRewardIds?: string[];
          })
        : {};
    const claimedIds = Array.isArray(prevBenefits.claimedCityRewardIds)
      ? prevBenefits.claimedCityRewardIds
      : [];

    const check = evaluateAllianceCityReward({
      cityName: city.name,
      cityTier: city.tier,
      isAllianceOwned: city.ownerAllianceId === player.allianceId,
      alreadyClaimed: claimedIds.includes(city.id),
    });
    if (!check.ok) return { ok: false, error: check.reason };

    const { error } = await db
      .schema("vertical_game")
      .from("players")
      .update({
        gold: Math.floor(Number(playerRow?.gold ?? player.resources.gold) + check.goldReward),
        merit_points: Math.floor(
          Number(playerRow?.merit_points ?? player.meritPoints ?? 0) + check.meritReward
        ),
        buildings_json: {
          ...prevBuildings,
          alliance_benefits: {
            ...prevBenefits,
            claimedCityRewardIds: [...claimedIds, city.id],
          },
        },
      })
      .eq("id", player.id);
    if (error) return { ok: false, error: `성지 보상 DB 반영 실패: ${error.message}` };

    const fresh = await container.getWorldSnapshot.execute(actor.userId);
    return { ok: true, data: { snapshot: fresh, note: check.reason } };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}
