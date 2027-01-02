"use server";

import { z } from "zod";
import { createGameContainer } from "@/application/composition-root";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import type {
  AllocatedGeneralStats,
  StatAllocationCombatBonus,
} from "@/domain/services/cheongyeol-combat-depth";
import {
  evaluateGeneralStatAllocationSave,
  hydrateGeneralStatAllocByPg,
  type GeneralStatAllocByPg,
} from "@/domain/services/cheonha-stat-allocation-policy";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";
import type { ActionResult } from "./game.actions";

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "무장 자유 스탯 저장 중 오류가 발생했습니다.";
}

/**
 * MOD-23: 《삼국지: 천하결전》 무장 자유 스탯 분배(무력·지력·통솔·선공 · 무료 초기화) 실서버 DB 영속화
 */
export async function saveGeneralStatAllocationAction(input: {
  readonly playerGeneralId: string;
  readonly allocation: AllocatedGeneralStats;
}): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly map: GeneralStatAllocByPg;
    readonly bonus: StatAllocationCombatBonus;
    readonly note: string;
  }>
> {
  try {
    const parsed = z
      .object({
        playerGeneralId: z.string().uuid(),
        allocation: z.object({
          FORCE: z.number().int().min(0).max(200),
          INTELLIGENCE: z.number().int().min(0).max(200),
          COMMAND: z.number().int().min(0).max(200),
          INITIATIVE: z.number().int().min(0).max(200),
        }),
      })
      .safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: "무장 자유 스탯 입력값이 올바르지 않습니다." };
    }

    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };

    const snapshot = await container.getWorldSnapshot.execute(actor.userId);
    const player = snapshot.myPlayer;
    if (!player) return { ok: false, error: "군주 정보를 찾을 수 없습니다." };

    const pg = snapshot.myGenerals.find((g) => g.id === parsed.data.playerGeneralId) ?? null;
    if (!pg) return { ok: false, error: "보유 중인 무장을 찾을 수 없습니다." };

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
    const currentMap = hydrateGeneralStatAllocByPg(prevBuildings.general_stat_alloc_by_pg);

    const evalRes = evaluateGeneralStatAllocationSave({
      map: currentMap,
      playerGeneralId: pg.id,
      generalLevel: pg.level,
      generalStars: pg.stars ?? 0,
      allocation: parsed.data.allocation,
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const { error } = await db
      .schema("vertical_game")
      .from("players")
      .update({
        buildings_json: {
          ...prevBuildings,
          general_stat_alloc_by_pg: evalRes.nextMap,
        },
      })
      .eq("id", player.id);
    if (error) return { ok: false, error: `자유 스탯 저장 실패: ${error.message}` };

    const freshSnapshot = await container.getWorldSnapshot.execute(actor.userId);
    const note =
      evalRes.usedPoints === 0
        ? `[${pg.general.name}] 자유 스탯이 무료 초기화되었습니다. (가용 ${evalRes.maxPoints}pt)`
        : `[${pg.general.name}] 자유 스탯 배분 저장 완료! (사용 ${evalRes.usedPoints}/${evalRes.maxPoints}pt · 병기 +${evalRes.bonus.physicalDamageBonusPct}% · 선공 +${evalRes.bonus.initiativeSpeedBonus})`;

    return {
      ok: true,
      data: {
        snapshot: freshSnapshot,
        map: evalRes.nextMap,
        bonus: evalRes.bonus,
        note,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}
