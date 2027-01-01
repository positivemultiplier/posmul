"use server";

import { z } from "zod";
import { createGameContainer } from "@/application/composition-root";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import {
  evaluateAllianceExpeditionAction,
  evaluateNationFoundingAction,
  evaluateRebelPurgeAction,
  evaluateSupplyTransportAction,
  evaluateSwornBrotherhoodUpdate,
  type PlayerAllianceLoopsState,
} from "@/domain/services/cheonha-alliance-loops-policy";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";
import type { ActionResult } from "./game.actions";

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "요청 처리 중 오류가 발생했습니다.";
}

function collectBuiltIds(raw: unknown): Set<string> {
  const out = new Set<string>();
  if (!raw || typeof raw !== "object") return out;
  for (const list of Object.values(raw as Record<string, unknown>)) {
    if (Array.isArray(list)) {
      for (const id of list) {
        if (typeof id === "string") out.add(id);
      }
    }
  }
  return out;
}

/**
 * MOD-14: 동맹 보급품 운송 실서버 DB 실행
 */
export async function dispatchAllianceSupplyAction(): Promise<
  ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly note: string }>
> {
  try {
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
      .select("buildings_json, food, wood, iron, stone, merit_points, storage_cap")
      .eq("id", player.id)
      .maybeSingle();

    const prevBuildings =
      playerRow?.buildings_json && typeof playerRow.buildings_json === "object"
        ? ({ ...(playerRow.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
        : {};
    const prevLoops = (prevBuildings.alliance_loops ?? {}) as PlayerAllianceLoopsState;
    const builtSet = collectBuiltIds(prevBuildings.alliance_city_buildings);
    const nowMs = Date.now();

    const evalRes = evaluateSupplyTransportAction({
      hasAlliance: Boolean(player.allianceId),
      hasOfficeBuilding: builtSet.has("OFFICE"),
      hasWarehouseBuilding: builtSet.has("WAREHOUSE"),
      lastSupplyAtMs: prevLoops.lastSupplyAtMs ?? null,
      nowMs,
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    const cap = Math.max(50000, Number(playerRow?.storage_cap ?? player.storageCap ?? 50000));
    const addCap = (cur: unknown, delta: number) => Math.min(cap, Math.floor(Number(cur ?? 0) + delta));

    await db
      .schema("vertical_game")
      .from("players")
      .update({
        food: addCap(playerRow?.food ?? player.resources.food, evalRes.resourceEachGain),
        wood: addCap(playerRow?.wood ?? player.resources.wood, evalRes.resourceEachGain),
        iron: addCap(playerRow?.iron ?? player.resources.iron, evalRes.resourceEachGain),
        stone: addCap(playerRow?.stone ?? player.resources.stone, evalRes.resourceEachGain),
        merit_points: Math.floor(Number(playerRow?.merit_points ?? player.meritPoints ?? 0) + evalRes.meritGain),
        buildings_json: {
          ...prevBuildings,
          alliance_loops: {
            ...prevLoops,
            lastSupplyAtMs: nowMs,
            supplyCount: Number(prevLoops.supplyCount ?? 0) + 1,
          },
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
 * MOD-14: 반란군 숙청 & 옥석 경매 배당 실서버 DB 실행
 */
export async function executeRebelPurgeAction(): Promise<
  ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly note: string }>
> {
  try {
    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    const snapshot = await container.getWorldSnapshot.execute(actor.userId);
    const player = snapshot.myPlayer;
    if (!player) return { ok: false, error: "군주 정보를 찾을 수 없습니다." };

    const myAlliance = snapshot.alliances.find((a) => a.id === player.allianceId);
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
    const prevLoops = (prevBuildings.alliance_loops ?? {}) as PlayerAllianceLoopsState;
    const builtSet = collectBuiltIds(prevBuildings.alliance_city_buildings);
    const todayKey = new Date().toISOString().slice(0, 10);

    const evalRes = evaluateRebelPurgeAction({
      hasAlliance: Boolean(player.allianceId),
      hasCampBarracks: builtSet.has("CAMP_BARRACKS"),
      memberCount: myAlliance?.memberCount ?? 15,
      lastRebelPurgeDayKey: prevLoops.lastRebelPurgeDayKey ?? null,
      todayKey,
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    await db
      .schema("vertical_game")
      .from("players")
      .update({
        gold: Math.floor(Number(playerRow?.gold ?? player.resources.gold ?? 0) + evalRes.goldDividend),
        merit_points: Math.floor(Number(playerRow?.merit_points ?? player.meritPoints ?? 0) + evalRes.meritGain),
        buildings_json: {
          ...prevBuildings,
          alliance_loops: {
            ...prevLoops,
            lastRebelPurgeDayKey: todayKey,
            rebelPurgeCount: Number(prevLoops.rebelPurgeCount ?? 0) + 1,
            totalAuctionGoldEarned: Number(prevLoops.totalAuctionGoldEarned ?? 0) + evalRes.goldDividend,
          },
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
 * MOD-14: 동맹 원정 (48시간 1회 회복 · 예비병 손실 0) 실서버 DB 실행
 */
export async function executeAllianceExpeditionAction(): Promise<
  ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly note: string }>
> {
  try {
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
      .select("buildings_json, gold, merit_points")
      .eq("id", player.id)
      .maybeSingle();

    const prevBuildings =
      playerRow?.buildings_json && typeof playerRow.buildings_json === "object"
        ? ({ ...(playerRow.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
        : {};
    const prevLoops = (prevBuildings.alliance_loops ?? {}) as PlayerAllianceLoopsState;
    const nowMs = Date.now();

    const evalRes = evaluateAllianceExpeditionAction({
      hasAlliance: Boolean(player.allianceId),
      lastExpeditionAtMs: prevLoops.lastExpeditionAtMs ?? null,
      nowMs,
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    await db
      .schema("vertical_game")
      .from("players")
      .update({
        gold: Math.floor(Number(playerRow?.gold ?? player.resources.gold ?? 0) + evalRes.goldGain),
        merit_points: Math.floor(Number(playerRow?.merit_points ?? player.meritPoints ?? 0) + evalRes.meritGain),
        buildings_json: {
          ...prevBuildings,
          alliance_loops: {
            ...prevLoops,
            lastExpeditionAtMs: nowMs,
            expeditionCount: Number(prevLoops.expeditionCount ?? 0) + 1,
          },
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
 * MOD-14: 5인 결의 창설/승급 & 오프라인 2부대 위탁 DB 영속화
 */
export async function saveSwornBrotherhoodAction(input: {
  readonly targetLevel: 1 | 2 | 3;
  readonly swornName: string;
  readonly delegatedSquadIds: ReadonlyArray<string>;
}): Promise<ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly note: string }>> {
  try {
    const parsed = z
      .object({
        targetLevel: z.union([z.literal(1), z.literal(2), z.literal(3)]),
        swornName: z.string().min(1).max(20),
        delegatedSquadIds: z.array(z.string().max(60)).max(2),
      })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "5인 결의 입력값이 올바르지 않습니다." };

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
      .select("buildings_json, gold")
      .eq("id", player.id)
      .maybeSingle();

    const prevBuildings =
      playerRow?.buildings_json && typeof playerRow.buildings_json === "object"
        ? ({ ...(playerRow.buildings_json as Record<string, unknown>) } as Record<string, unknown>)
        : {};
    const prevLoops = (prevBuildings.alliance_loops ?? {}) as PlayerAllianceLoopsState;
    const curGold = Number(playerRow?.gold ?? player.resources.gold ?? 0);

    const evalRes = evaluateSwornBrotherhoodUpdate({
      hasAlliance: Boolean(player.allianceId),
      currentLevel: (prevLoops.swornLevel ?? 1) as 1 | 2 | 3,
      targetLevel: parsed.data.targetLevel,
      swornName: parsed.data.swornName,
      delegatedSquadIds: parsed.data.delegatedSquadIds,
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
          alliance_loops: {
            ...prevLoops,
            swornLevel: evalRes.nextLevel,
            swornName: evalRes.cleanName,
            swornFriendship: Number(prevLoops.swornFriendship ?? 0) + 200,
            swornDelegatedSquadIds: evalRes.cleanSquadIds,
          },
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
 * MOD-14: 건국(국책) 선포 실서버 DB 영속화
 */
export async function foundAllianceNationAction(input: {
  readonly nationTitle: string;
}): Promise<ActionResult<{ readonly snapshot: WorldSnapshotDto; readonly note: string }>> {
  try {
    const parsed = z.object({ nationTitle: z.string().min(1).max(10) }).safeParse(input);
    if (!parsed.success) return { ok: false, error: "국호는 1~10자로 입력해 주세요." };

    const container = createGameContainer();
    const actor = await container.authPort.getCurrentActor();
    if (!actor) return { ok: false, error: "로그인이 필요합니다." };
    const snapshot = await container.getWorldSnapshot.execute(actor.userId);
    const player = snapshot.myPlayer;
    if (!player) return { ok: false, error: "군주 정보를 찾을 수 없습니다." };

    const ownsCapital = snapshot.cities.some(
      (c) => c.ownerAllianceId === player.allianceId && c.tier <= 2
    );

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
    const prevLoops = (prevBuildings.alliance_loops ?? {}) as PlayerAllianceLoopsState;

    const evalRes = evaluateNationFoundingAction({
      hasAlliance: Boolean(player.allianceId),
      ownsCapitalTierCity: ownsCapital,
      alreadyFounded: Boolean(prevLoops.nationFounded),
      nationTitle: parsed.data.nationTitle,
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    await db
      .schema("vertical_game")
      .from("players")
      .update({
        merit_points: Math.floor(Number(playerRow?.merit_points ?? player.meritPoints ?? 0) + evalRes.meritGain),
        buildings_json: {
          ...prevBuildings,
          alliance_loops: {
            ...prevLoops,
            nationFounded: true,
            nationTitle: evalRes.cleanTitle,
          },
        },
      })
      .eq("id", player.id);

    const fresh = await container.getWorldSnapshot.execute(actor.userId);
    return { ok: true, data: { snapshot: fresh, note: evalRes.note } };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}
