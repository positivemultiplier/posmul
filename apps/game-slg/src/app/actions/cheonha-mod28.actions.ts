"use server";

import { createGameContainer } from "@/application/composition-root";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import { serializeServerCosmeticsLoadout } from "@/domain/services/cheonha-cosmetics-persistence-policy";
import type { PlayerCosmeticsLoadout } from "@/domain/services/cosmetics-catalog";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";
import type { ActionResult } from "./game.actions";

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "외형 설정 저장 중 오류가 발생했습니다.";
}

/**
 * MOD-28: 《삼국지: 천하결전》 외형(치장) 로드아웃 실서버 DB 영속화
 * - vertical_game.players.buildings_json.cosmetics_loadout 에 저장
 */
export async function saveCosmeticsLoadoutAction(input: {
  readonly loadout: Partial<PlayerCosmeticsLoadout>;
}): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly loadout: PlayerCosmeticsLoadout;
  }>
> {
  try {
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };

    const snapshot = await container.getWorldSnapshot.execute(actor.userId);
    const player = snapshot.myPlayer;
    if (!player) return { ok: false, error: "군주 정보를 찾을 수 없습니다." };

    const sanitized = serializeServerCosmeticsLoadout(input?.loadout);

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

    const { error } = await db
      .schema("vertical_game")
      .from("players")
      .update({
        buildings_json: {
          ...prevBuildings,
          cosmetics_loadout: sanitized,
        },
      })
      .eq("id", player.id);

    if (error) return { ok: false, error: `외형 설정 DB 저장 실패: ${error.message}` };

    const freshSnapshot = await container.getWorldSnapshot.execute(actor.userId);
    return {
      ok: true,
      data: {
        snapshot: freshSnapshot,
        loadout: sanitized,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}
