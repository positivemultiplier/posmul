"use server";

import { z } from "zod";
import { createGameContainer } from "@/application/composition-root";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import {
  BANDIT_STAMINA_COST,
  computeBanditAvailableCharges,
  evaluateBanditSubjugation,
} from "@/domain/services/cheonha-bandit-and-profession-policy";
import {
  castProfessionFieldSkill,
  type ProfessionFieldSkillId,
} from "@/domain/services/profession-field-skills";
import type { SlgProfessionId } from "@/domain/services/pioneering-rules";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";
import type { ActionResult } from "./game.actions";

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "요청 처리 중 오류가 발생했습니다.";
}

/**
 * MOD-10: 실서버 DB 영속 도적 토벌 (6회 누적 · 일 +2회 충전 · 체력 15 소모 · 자원/동전/전공/EXP 즉시 지급)
 */
export async function executeBanditSubjugationAction(input: {
  readonly squadId: string;
  readonly tier: 1 | 2 | 3 | 4 | 5;
}): Promise<ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly note: string }>> {
  try {
    const parsed = z
      .object({
        squadId: z.string().uuid(),
        tier: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
      })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "도적 토벌 입력값이 올바르지 않습니다." };

    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    const snapshot = await container.getWorldSnapshot.execute(actor.userId);
    const player = snapshot.myPlayer;
    if (!player) return { ok: false, error: "군주 정보를 찾을 수 없습니다." };

    const squad = snapshot.mySquads.find((s) => s.id === parsed.data.squadId);
    if (!squad) return { ok: false, error: "선택한 부대를 찾을 수 없습니다." };
    const pgIds = [squad.commanderPgId, squad.vice1PgId, squad.vice2PgId].filter(
      (id): id is string => Boolean(id)
    );
    const members = snapshot.myGenerals.filter((g) => pgIds.includes(g.id));
    const minStamina =
      members.length > 0 ? Math.min(...members.map((m) => Number(m.stamina ?? 0))) : 0;

    const db = getGameAdminClient();
    const { data: playerRow } = await db
      .schema("vertical_game")
      .from("players")
      .select("buildings_json, food, wood, iron, stone, gold, merit_points, storage_cap")
      .eq("id", player.id)
      .maybeSingle();

    const prevBuildings =
      playerRow?.buildings_json && typeof playerRow.buildings_json === "object"
        ? ({ ...(playerRow.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
        : {};
    const prevBandit =
      prevBuildings.bandit_subjugation && typeof prevBuildings.bandit_subjugation === "object"
        ? (prevBuildings.bandit_subjugation as {
            storedCharges?: number;
            lastRechargeDayKey?: string;
            totalClears?: number;
          })
        : null;

    const todayKey = new Date().toISOString().slice(0, 10);
    const available = computeBanditAvailableCharges({
      storedCharges: prevBandit?.storedCharges,
      lastRechargeDayKey: prevBandit?.lastRechargeDayKey,
      todayKey,
    });

    const evalRes = evaluateBanditSubjugation({
      tier: parsed.data.tier,
      availableCharges: available,
      squadMinStamina: minStamina,
      squadTroops: squad.troopsCount,
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const cap = Math.max(50000, Number(playerRow?.storage_cap ?? player.storageCap ?? 50000));
    const addCap = (cur: unknown, delta: number) => Math.min(cap, Math.floor(Number(cur ?? 0) + delta));

    await Promise.all([
      db
        .schema("vertical_game")
        .from("players")
        .update({
          food: addCap(playerRow?.food ?? player.resources.food, evalRes.spec.resourceEach),
          wood: addCap(playerRow?.wood ?? player.resources.wood, evalRes.spec.resourceEach),
          iron: addCap(playerRow?.iron ?? player.resources.iron, evalRes.spec.resourceEach),
          stone: addCap(playerRow?.stone ?? player.resources.stone, evalRes.spec.resourceEach),
          gold: Math.floor(Number(playerRow?.gold ?? player.resources.gold) + evalRes.spec.goldReward),
          merit_points: Math.floor(Number(playerRow?.merit_points ?? player.meritPoints ?? 0) + evalRes.spec.meritReward),
          buildings_json: {
            ...prevBuildings,
            bandit_subjugation: {
              storedCharges: Math.max(0, available - 1),
              lastRechargeDayKey: todayKey,
              totalClears: Number(prevBandit?.totalClears ?? 0) + 1,
            },
          },
        })
        .eq("id", player.id),
      ...members.map((m) =>
        db
          .schema("vertical_game")
          .from("player_generals")
          .update({
            stamina: Math.max(0, Number(m.stamina ?? 0) - BANDIT_STAMINA_COST),
            exp: Math.floor(Number(m.exp ?? 0) + evalRes.spec.generalExpReward),
          })
          .eq("id", m.id)
      ),
    ]);

    const fresh = await container.getWorldSnapshot.execute(actor.userId);
    return { ok: true, data: { snapshot: fresh, note: evalRes.reason } };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/**
 * MOD-10: 실서버 DB 영속 6대 직업 전장 스킬 시전 (쿨타임·자원·예비병력 DB 영속화)
 */
export async function castProfessionFieldSkillAction(input: {
  readonly professionId: SlgProfessionId;
  readonly skillId: ProfessionFieldSkillId;
  readonly targetQ: number;
  readonly targetR: number;
  readonly occupiedCoordKeys?: ReadonlyArray<string>;
}): Promise<
  ActionResult<{
    readonly snapshot: WorldSnapshotDto;
    readonly note: string;
    readonly spawnedStructure: ReturnType<typeof castProfessionFieldSkill>["spawnedStructure"];
    readonly activateChargeBoost: boolean;
  }>
> {
  try {
    const parsed = z
      .object({
        professionId: z.string().min(1).max(32),
        skillId: z.string().min(1).max(40),
        targetQ: z.number().int().min(0).max(200),
        targetR: z.number().int().min(0).max(200),
        occupiedCoordKeys: z.array(z.string().max(20)).max(200).optional(),
      })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "직업 스킬 입력값이 올바르지 않습니다." };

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
      .select("buildings_json, food, wood, iron, stone, storage_cap")
      .eq("id", player.id)
      .maybeSingle();

    const prevBuildings =
      playerRow?.buildings_json && typeof playerRow.buildings_json === "object"
        ? ({ ...(playerRow.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
        : {};
    const prevProf =
      prevBuildings.profession_state && typeof prevBuildings.profession_state === "object"
        ? (prevBuildings.profession_state as { cooldowns?: Record<string, number> })
        : {};
    const prevCooldowns = prevProf.cooldowns ?? {};
    const nowMs = Date.now();

    const curFood = Number(playerRow?.food ?? player.resources.food);
    const curWood = Number(playerRow?.wood ?? player.resources.wood);
    const curIron = Number(playerRow?.iron ?? player.resources.iron);
    const curStone = Number(playerRow?.stone ?? player.resources.stone);

    const result = castProfessionFieldSkill({
      professionId: parsed.data.professionId as SlgProfessionId,
      skillId: parsed.data.skillId as ProfessionFieldSkillId,
      targetQ: parsed.data.targetQ,
      targetR: parsed.data.targetR,
      resources: { food: curFood, wood: curWood, iron: curIron, stone: curStone },
      lastCastAtMs: Number(prevCooldowns[parsed.data.skillId] ?? 0),
      nowMs,
      mapSize: Math.max(40, snapshot.season.mapSize ?? 120),
      occupiedCoords: new Set(parsed.data.occupiedCoordKeys ?? []),
    });
    if (!result.ok) return { ok: false, error: result.toastMessage };

    const cap = Math.max(50000, Number(playerRow?.storage_cap ?? player.storageCap ?? 50000));
    const clampRes = (v: number) => Math.max(0, Math.min(cap, Math.floor(v)));
    const primarySquad = snapshot.mySquads[0] ?? null;

    await Promise.all([
      db
        .schema("vertical_game")
        .from("players")
        .update({
          food: clampRes(curFood + result.resourceDelta.food),
          wood: clampRes(curWood + result.resourceDelta.wood),
          iron: clampRes(curIron + result.resourceDelta.iron),
          stone: clampRes(curStone + result.resourceDelta.stone),
          buildings_json: {
            ...prevBuildings,
            profession_id: parsed.data.professionId,
            profession_state: {
              ...prevProf,
              cooldowns: {
                ...prevCooldowns,
                [parsed.data.skillId]: nowMs,
              },
            },
          },
        })
        .eq("id", player.id),
      result.troopBonus > 0 && primarySquad
        ? db
            .schema("vertical_game")
            .from("squads")
            .update({
              troops_count: Math.min(
                Math.max(primarySquad.maxTroops, primarySquad.troopsCount),
                primarySquad.troopsCount + result.troopBonus
              ),
            })
            .eq("id", primarySquad.id)
        : Promise.resolve(),
    ]);

    const fresh = await container.getWorldSnapshot.execute(actor.userId);
    return {
      ok: true,
      data: {
        snapshot: fresh,
        note: result.toastMessage,
        spawnedStructure: result.spawnedStructure,
        activateChargeBoost: result.activateChargeBoost,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}
