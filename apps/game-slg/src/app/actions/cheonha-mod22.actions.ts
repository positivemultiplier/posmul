"use server";

import { z } from "zod";
import { createGameContainer } from "@/application/composition-root";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import type { PlayerEntity } from "@/domain/entities/game-models";
import {
  CITY_PREDICTION_CHOICES,
  evaluateCityPredictionRewardClaim,
  evaluateCityPredictionVote,
  hydrateCityPredictionsState,
  type CityPredictionChoice,
  type CityPredictionsServerState,
} from "@/domain/services/cheonha-city-prediction-policy";
import { getCityGarrisonStatus } from "@/domain/services/city-siege-policy";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";
import type { ActionResult } from "./game.actions";

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "성채 예측 처리 중 오류가 발생했습니다.";
}

function resolveActualWinner(owner: PlayerEntity | null): CityPredictionChoice {
  if (!owner) return "NEUTRAL";
  if (owner.factionType === "USER") return "USER";
  if (owner.nickname.includes("손권") || owner.nickname.includes("오")) return "AI_WU";
  return "AI_WEI";
}

/**
 * MOD-22: 기부 성채 수성 승자 예측 투표 실서버 DB 영속화
 */
export async function voteCityPredictionAction(input: {
  readonly cityId: string;
  readonly choice: CityPredictionChoice;
}): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly state: CityPredictionsServerState;
    readonly note: string;
  }>
> {
  try {
    const parsed = z
      .object({
        cityId: z.string().min(1).max(80),
        choice: z.enum(CITY_PREDICTION_CHOICES),
      })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "성채 예측 투표 입력값이 올바르지 않습니다." };

    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };

    const snapshot = await container.getWorldSnapshot.execute(actor.userId);
    const player = snapshot.myPlayer;
    if (!player) return { ok: false, error: "군주 정보를 찾을 수 없습니다." };

    const city = snapshot.cities.find((c) => c.id === parsed.data.cityId) ?? null;
    if (!city) return { ok: false, error: "해당 기부 성채를 찾을 수 없습니다." };

    const garrison = getCityGarrisonStatus({ city });
    const isClosed = garrison.isUnderSiege || city.status === "HOLDING" || city.status === "DONATED";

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
    const currentState = hydrateCityPredictionsState(prevBuildings.city_predictions);

    const evalRes = evaluateCityPredictionVote({
      state: currentState,
      cityId: city.id,
      choice: parsed.data.choice,
      isClosed,
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const { error } = await db
      .schema("vertical_game")
      .from("players")
      .update({
        buildings_json: {
          ...prevBuildings,
          city_predictions: evalRes.nextState,
        },
      })
      .eq("id", player.id);
    if (error) return { ok: false, error: `예측 투표 저장 실패: ${error.message}` };

    const freshSnapshot = await container.getWorldSnapshot.execute(actor.userId);
    return {
      ok: true,
      data: {
        snapshot: freshSnapshot,
        state: evalRes.nextState,
        note: `[${city.name}] 최종 수성 세력 예측이 서버에 저장되었습니다.`,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/**
 * MOD-22: 기부 성채 수성 예측 적중 보상(황금 +500 · 전공 +300) 실서버 DB 수령
 */
export async function claimCityPredictionRewardAction(input: {
  readonly cityId: string;
}): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly state: CityPredictionsServerState;
    readonly note: string;
  }>
> {
  try {
    const parsed = z.object({ cityId: z.string().min(1).max(80) }).safeParse(input);
    if (!parsed.success) return { ok: false, error: "성채 ID가 올바르지 않습니다." };

    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };

    const snapshot = await container.getWorldSnapshot.execute(actor.userId);
    const player = snapshot.myPlayer;
    if (!player) return { ok: false, error: "군주 정보를 찾을 수 없습니다." };

    const city = snapshot.cities.find((c) => c.id === parsed.data.cityId) ?? null;
    if (!city) return { ok: false, error: "해당 기부 성채를 찾을 수 없습니다." };

    const owner = city.ownerPlayerId
      ? snapshot.players.find((p) => p.id === city.ownerPlayerId) ?? null
      : null;
    const actualWinner = resolveActualWinner(owner);

    const db = getGameAdminClient();
    const { data: row } = await db
      .schema("vertical_game")
      .from("players")
      .select("buildings_json, gold, merit_points")
      .eq("id", player.id)
      .maybeSingle();

    const prevBuildings =
      row?.buildings_json && typeof row.buildings_json === "object"
        ? ({ ...(row.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
        : {};
    const currentState = hydrateCityPredictionsState(prevBuildings.city_predictions);

    const evalRes = evaluateCityPredictionRewardClaim({
      state: currentState,
      cityId: city.id,
      cityStatus: city.status,
      actualWinner,
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const currentGold = Number(row?.gold ?? player.resources.gold ?? 0);
    const currentMerit = Number(row?.merit_points ?? player.meritPoints ?? 0);

    const { error } = await db
      .schema("vertical_game")
      .from("players")
      .update({
        gold: currentGold + evalRes.goldReward,
        merit_points: currentMerit + evalRes.meritReward,
        buildings_json: {
          ...prevBuildings,
          city_predictions: evalRes.nextState,
        },
      })
      .eq("id", player.id);
    if (error) return { ok: false, error: `예측 적중 보상 지급 실패: ${error.message}` };

    const freshSnapshot = await container.getWorldSnapshot.execute(actor.userId);
    return {
      ok: true,
      data: {
        snapshot: freshSnapshot,
        state: evalRes.nextState,
        note: `[${city.name}] 예측 적중 보상 수령 완료! (황금 +${evalRes.goldReward} · 전공 +${evalRes.meritReward})`,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}
