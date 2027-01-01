"use server";

import { z } from "zod";
import { createGameContainer } from "@/application/composition-root";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import {
  appraiseHorse,
  breedHorses,
  continuousRefineGear,
  polishGearTraits,
  refineGearBaseStat,
} from "@/domain/services/cheongyeol-equipment-horses";
import {
  evaluateBuyForgeMaterialBundle,
  hydrateForgeAndStableState,
  type ForgeMaterialBundleId,
  type PlayerForgeAndStableState,
} from "@/domain/services/cheonha-forge-and-stable-policy";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";
import type { ActionResult } from "./game.actions";

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "요청 처리 중 오류가 발생했습니다.";
}

type ForgeActionOutcome = ActionResult<{
  readonly snapshot: WorldSnapshotDto;
  readonly forgeState: PlayerForgeAndStableState;
  readonly note: string;
}>;

async function loadPlayerForgeRow() {
  const container = createGameContainer();
  const actor = await container.authPort.getCurrentActor();
  if (!actor) return { ok: false as const, error: "로그인이 필요합니다." };
  const snapshot = await container.getWorldSnapshot.execute(actor.userId);
  const player = snapshot.myPlayer;
  if (!player) return { ok: false as const, error: "군주 정보를 찾을 수 없습니다." };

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
  const state = hydrateForgeAndStableState(prevBuildings.forge_and_stable);
  return {
    ok: true as const,
    container,
    actor,
    player,
    db,
    prevBuildings,
    curGold: Number(playerRow?.gold ?? player.resources.gold ?? 0),
    state,
  };
}

/**
 * MOD-15: 대장간 장비 단건 제련 / 5회 연속 제련 (자동 유지·포기) 실서버 DB 영속화
 */
export async function refineForgeGearAction(input: {
  readonly gearId: string;
  readonly continuous?: boolean;
}): Promise<ForgeActionOutcome> {
  try {
    const parsed = z
      .object({ gearId: z.string().min(1).max(80), continuous: z.boolean().optional() })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "제련 대상 장비가 올바르지 않습니다." };

    const loaded = await loadPlayerForgeRow();
    if (!loaded.ok) return loaded;

    const target = loaded.state.gearList.find((g) => g.id === parsed.data.gearId);
    if (!target) return { ok: false, error: "해당 장비를 찾을 수 없습니다." };

    let nextState: PlayerForgeAndStableState;
    let note: string;
    if (parsed.data.continuous) {
      const res = continuousRefineGear({
        item: target,
        ironSandCount: loaded.state.ironSand,
        maxRolls: 5,
        seed: `cref-${loaded.player.id}-${loaded.state.rollCount}`,
      });
      if (!res.ok) return { ok: false, error: res.reason };
      nextState = {
        ...loaded.state,
        ironSand: res.ironSandLeft,
        rollCount: loaded.state.rollCount + 1,
        gearList: loaded.state.gearList.map((g) => (g.id === target.id ? res.updated : g)),
      };
      note = `연속 제련 ${res.rollsUsed}회 완료 (유지 ${res.keptCount} · 포기 ${res.discardedCount}) → ${res.updated.name} ${res.updated.baseStatLabel} +${res.updated.baseStatValue}`;
    } else {
      const res = refineGearBaseStat({
        item: target,
        ironSandCount: loaded.state.ironSand,
        seed: `ref-${loaded.player.id}-${loaded.state.rollCount}`,
      });
      if (!res.ok) return { ok: false, error: res.reason };
      nextState = {
        ...loaded.state,
        ironSand: res.ironSandLeft,
        rollCount: loaded.state.rollCount + 1,
        gearList: loaded.state.gearList.map((g) => (g.id === target.id ? res.updated : g)),
      };
      note = `제련 완료: ${res.updated.name} ${res.updated.baseStatLabel} +${res.updated.baseStatValue}`;
    }

    await loaded.db
      .schema("vertical_game")
      .from("players")
      .update({
        buildings_json: {
          ...loaded.prevBuildings,
          forge_and_stable: nextState,
        },
      })
      .eq("id", loaded.player.id);

    const fresh = await loaded.container.getWorldSnapshot.execute(loaded.actor.userId);
    return { ok: true, data: { snapshot: fresh, forgeState: nextState, note } };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/**
 * MOD-15: 대장간 장비 연마(전용 특기 보존 · 일반 특기/이펙트 갱신) 실서버 DB 영속화
 */
export async function polishForgeGearAction(input: {
  readonly gearId: string;
}): Promise<ForgeActionOutcome> {
  try {
    const parsed = z.object({ gearId: z.string().min(1).max(80) }).safeParse(input);
    if (!parsed.success) return { ok: false, error: "연마 대상 장비가 올바르지 않습니다." };

    const loaded = await loadPlayerForgeRow();
    if (!loaded.ok) return loaded;

    const target = loaded.state.gearList.find((g) => g.id === parsed.data.gearId);
    if (!target) return { ok: false, error: "해당 장비를 찾을 수 없습니다." };

    const res = polishGearTraits({
      item: target,
      polishStoneCount: loaded.state.polishStone,
      seed: `pol-${loaded.player.id}-${loaded.state.rollCount}`,
    });
    if (!res.ok) return { ok: false, error: res.reason };

    const nextState: PlayerForgeAndStableState = {
      ...loaded.state,
      polishStone: res.polishStoneLeft,
      rollCount: loaded.state.rollCount + 1,
      gearList: loaded.state.gearList.map((g) => (g.id === target.id ? res.updated : g)),
    };

    await loaded.db
      .schema("vertical_game")
      .from("players")
      .update({
        buildings_json: {
          ...loaded.prevBuildings,
          forge_and_stable: nextState,
        },
      })
      .eq("id", loaded.player.id);

    const fresh = await loaded.container.getWorldSnapshot.execute(loaded.actor.userId);
    return {
      ok: true,
      data: {
        snapshot: fresh,
        forgeState: nextState,
        note: `연마 완료: 특기 [${res.updated.specialSkill?.name ?? "없음"}] · 이펙트 [${res.updated.effect?.name ?? "없음"}]`,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/**
 * MOD-15: 말 시장 상마사(1~10급) 상마 실서버 DB 영속화
 */
export async function appraiseStableHorseAction(input: {
  readonly masterLevel: number;
}): Promise<ForgeActionOutcome> {
  try {
    const parsed = z.object({ masterLevel: z.number().int().min(1).max(10) }).safeParse(input);
    if (!parsed.success) return { ok: false, error: "상마사 등급이 올바르지 않습니다." };

    const loaded = await loadPlayerForgeRow();
    if (!loaded.ok) return loaded;

    const res = appraiseHorse({
      masterLevel: parsed.data.masterLevel,
      horseTokenCount: loaded.state.horseTokens,
      seed: `app-${loaded.player.id}-${loaded.state.rollCount}`,
    });
    if (!res.ok) return { ok: false, error: res.reason };

    const nextState: PlayerForgeAndStableState = {
      ...loaded.state,
      masterLevel: parsed.data.masterLevel,
      horseTokens: res.horseTokenLeft,
      rollCount: loaded.state.rollCount + 1,
      stable: [res.horse, ...loaded.state.stable].slice(0, 12),
    };

    await loaded.db
      .schema("vertical_game")
      .from("players")
      .update({
        buildings_json: {
          ...loaded.prevBuildings,
          forge_and_stable: nextState,
        },
      })
      .eq("id", loaded.player.id);

    const fresh = await loaded.container.getWorldSnapshot.execute(loaded.actor.userId);
    return {
      ok: true,
      data: {
        snapshot: fresh,
        forgeState: nextState,
        note: `상마 획득: [${res.horse.rarity}] ${res.horse.name} (선공 +${res.horse.baseStatValue})`,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/**
 * MOD-15: 말 시장 영웅/전설 명마 2필 번식 실서버 DB 영속화
 */
export async function breedStableHorsesAction(): Promise<ForgeActionOutcome> {
  try {
    const loaded = await loadPlayerForgeRow();
    if (!loaded.ok) return loaded;

    const eligible = loaded.state.stable.filter(
      (h) => h.rarity === "EPIC" || h.rarity === "LEGENDARY"
    );
    if (eligible.length < 2) {
      return { ok: false, error: "영웅 또는 전설 등급 탈것 2마리가 필요합니다." };
    }

    const res = breedHorses({
      parentA: eligible[0]!,
      parentB: eligible[1]!,
      seed: `breed-${loaded.player.id}-${loaded.state.rollCount}`,
    });
    if (!res.ok) return { ok: false, error: res.reason };

    const consumedIds = new Set([eligible[0]!.id, eligible[1]!.id]);
    const nextState: PlayerForgeAndStableState = {
      ...loaded.state,
      rollCount: loaded.state.rollCount + 1,
      stable: [res.offspring, ...loaded.state.stable.filter((h) => !consumedIds.has(h.id))].slice(
        0,
        12
      ),
    };

    await loaded.db
      .schema("vertical_game")
      .from("players")
      .update({
        buildings_json: {
          ...loaded.prevBuildings,
          forge_and_stable: nextState,
        },
      })
      .eq("id", loaded.player.id);

    const fresh = await loaded.container.getWorldSnapshot.execute(loaded.actor.userId);
    return {
      ok: true,
      data: {
        snapshot: fresh,
        forgeState: nextState,
        note: `번식 성공: [${res.offspring.rarity}] ${res.offspring.name} 탄생!`,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/**
 * MOD-15: 대장간·말시장 재료(철영사/연마석/상마령) 동전 보충 실서버 DB 영속화
 */
export async function buyForgeMaterialsAction(input: {
  readonly bundle: ForgeMaterialBundleId;
}): Promise<ForgeActionOutcome> {
  try {
    const parsed = z
      .object({ bundle: z.enum(["IRON_SAND", "POLISH_STONE", "HORSE_TOKEN"]) })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "구매할 재료가 올바르지 않습니다." };

    const loaded = await loadPlayerForgeRow();
    if (!loaded.ok) return loaded;

    const evalRes = evaluateBuyForgeMaterialBundle({
      bundle: parsed.data.bundle,
      currentGold: loaded.curGold,
      state: loaded.state,
    });
    if (!evalRes.ok) return { ok: false, error: evalRes.reason };

    await loaded.db
      .schema("vertical_game")
      .from("players")
      .update({
        gold: Math.max(0, Math.floor(loaded.curGold - evalRes.goldCost)),
        buildings_json: {
          ...loaded.prevBuildings,
          forge_and_stable: evalRes.nextState,
        },
      })
      .eq("id", loaded.player.id);

    const fresh = await loaded.container.getWorldSnapshot.execute(loaded.actor.userId);
    return {
      ok: true,
      data: { snapshot: fresh, forgeState: evalRes.nextState, note: evalRes.note },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}
