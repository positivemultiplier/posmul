"use server";

import { z } from "zod";
import { createGameContainer } from "@/application/composition-root";
import type { WorldSnapshotDto } from "@/application/use-cases/world-session.use-cases";
import {
  calculateQueueStepStaminaCost,
  validateCommandQueueSequence,
  type SquadQueueCommandItem,
} from "@/domain/services/command-queue-policy";
import { calculateUnifiedMarchDurationSeconds } from "@/domain/services/player-loop-config";
import { evaluateSeasonSettlementScore } from "@/domain/services/cheonha-official-guide-policy";
import { getGameAdminClient } from "@/infrastructure/supabase/admin";
import type { ActionResult } from "./game.actions";

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "멀티플레이 요청 처리 중 오류가 발생했습니다.";
}

async function resolveAuthenticatedPlayer() {
  const container = createGameContainer();
  const actor = await container.authPort.getCurrentActor();
  if (!actor) throw new Error("로그인이 필요합니다.");

  const db = getGameAdminClient();
  const { data: season } = await db
    .schema("vertical_game")
    .from("seasons")
    .select("id")
    .eq("status", "ACTIVE")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!season) throw new Error("활성 시즌을 찾을 수 없습니다.");

  const { data: player } = await db
    .schema("vertical_game")
    .from("players")
    .select("id, season_id, home_q, home_r, nickname")
    .eq("season_id", season.id)
    .eq("user_id", actor.userId)
    .maybeSingle();

  if (!player) throw new Error("먼저 시즌에 군주를 생성해 주세요.");

  return {
    container,
    actor,
    db,
    seasonId: season.id as string,
    player: player as { id: string; season_id: string; home_q: number; home_r: number; nickname: string },
  };
}

/** #4: 라운지 세력·역할·스타터 무장 선택을 DB 컬럼에 원자 영속 저장 */
export async function saveLoungeSelectionAction(input: {
  factionId: "WEI" | "SHU" | "WU";
  roleId: "VANGUARD" | "ENGINEER" | "LOGISTICS" | "DEFENDER";
  starterGeneralCode?: string | null;
}): Promise<ActionResult<WorldSnapshotDto>> {
  try {
    const parsed = z
      .object({
        factionId: z.enum(["WEI", "SHU", "WU"]),
        roleId: z.enum(["VANGUARD", "ENGINEER", "LOGISTICS", "DEFENDER"]),
        starterGeneralCode: z.string().max(40).nullable().optional(),
      })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "라운지 선택 입력값이 올바르지 않습니다." };

    const { container, actor, db, player } = await resolveAuthenticatedPlayer();
    const { error } = await db.schema("vertical_game").rpc("rpc_save_lounge_selection_atomic", {
      p_player_id: player.id,
      p_faction: parsed.data.factionId,
      p_role: parsed.data.roleId,
      p_starter_code: parsed.data.starterGeneralCode ?? null,
    });
    if (error) return { ok: false, error: error.message };

    return { ok: true, data: await container.getWorldSnapshot.execute(actor.userId) };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/** #10: 접근 중인 타 플레이어 행군에 대한 서버 권위 요격 정산 (양쪽 전보 동일 기록) */
export async function interceptEnemyMarchAction(input: {
  defenderSquadId: string;
  enemyMarchId: string;
}): Promise<
  ActionResult<{
    readonly interceptWon: boolean;
    readonly summary: string;
    readonly snapshot: WorldSnapshotDto;
  }>
> {
  try {
    const parsed = z
      .object({
        defenderSquadId: z.string().uuid(),
        enemyMarchId: z.string().uuid(),
      })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "요격 부대 또는 대상 행군 ID가 올바르지 않습니다." };

    const { container, actor, db, player } = await resolveAuthenticatedPlayer();
    const { data, error } = await db.schema("vertical_game").rpc("rpc_intercept_march_atomic", {
      p_defender_player_id: player.id,
      p_defender_squad_id: parsed.data.defenderSquadId,
      p_enemy_march_id: parsed.data.enemyMarchId,
    });
    if (error) return { ok: false, error: error.message };

    const payload = (data ?? {}) as { intercept_won?: boolean; summary?: string };
    return {
      ok: true,
      data: {
        interceptWon: Boolean(payload.intercept_won),
        summary: payload.summary ?? "요격 교전이 정산되었습니다.",
        snapshot: await container.getWorldSnapshot.execute(actor.userId),
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/** #14: 공유 도로 건설 프로젝트 기여 (공병 1.5배 우대 · 완성 시 모든 접속자 공용 도로 개통) */
export async function contributeRoadProjectAction(input: {
  q: number;
  r: number;
  points?: number;
}): Promise<
  ActionResult<{
    readonly completed: boolean;
    readonly currentPoints: number;
    readonly requiredPoints: number;
    readonly addedPoints: number;
    readonly snapshot: WorldSnapshotDto;
  }>
> {
  try {
    const parsed = z
      .object({
        q: z.number().int().min(0).max(119),
        r: z.number().int().min(0).max(119),
        points: z.number().int().min(10).max(100).optional(),
      })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "도로 건설 좌표가 올바르지 않습니다." };

    const { container, actor, db, player } = await resolveAuthenticatedPlayer();
    const { data, error } = await db.schema("vertical_game").rpc("rpc_contribute_road_atomic", {
      p_player_id: player.id,
      p_q: parsed.data.q,
      p_r: parsed.data.r,
      p_points: parsed.data.points ?? 50,
    });
    if (error) return { ok: false, error: error.message };

    const payload = (data ?? {}) as {
      completed?: boolean;
      current_points?: number;
      required_points?: number;
      added_points?: number;
    };
    return {
      ok: true,
      data: {
        completed: Boolean(payload.completed),
        currentPoints: Number(payload.current_points ?? 0),
        requiredPoints: Number(payload.required_points ?? 100),
        addedPoints: Number(payload.added_points ?? 0),
        snapshot: await container.getWorldSnapshot.execute(actor.userId),
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/** #15: 공유 공성 충차 운송·호위 기여 (성벽 체력·충차 진행도·1틱 준비 상태 모두에게 공유) */
export async function contributeCitySiegeConvoyAction(input: {
  cityId: string;
  points?: number;
}): Promise<
  ActionResult<{
    readonly convoyProgress: number;
    readonly convoyTarget: number;
    readonly oneTickReady: boolean;
    readonly addedPoints: number;
    readonly snapshot: WorldSnapshotDto;
  }>
> {
  try {
    const parsed = z
      .object({
        cityId: z.string().uuid(),
        points: z.number().int().min(10).max(100).optional(),
      })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "공성 대상 성채 정보가 올바르지 않습니다." };

    const { container, actor, db, player } = await resolveAuthenticatedPlayer();
    const { data, error } = await db
      .schema("vertical_game")
      .rpc("rpc_contribute_city_siege_convoy_atomic", {
        p_player_id: player.id,
        p_city_id: parsed.data.cityId,
        p_points: parsed.data.points ?? 35,
      });
    if (error) return { ok: false, error: error.message };

    const payload = (data ?? {}) as {
      convoy_progress?: number;
      convoy_target?: number;
      one_tick_ready?: boolean;
      added_points?: number;
    };
    return {
      ok: true,
      data: {
        convoyProgress: Number(payload.convoy_progress ?? 0),
        convoyTarget: Number(payload.convoy_target ?? 100),
        oneTickReady: Boolean(payload.one_tick_ready),
        addedPoints: Number(payload.added_points ?? 0),
        snapshot: await container.getWorldSnapshot.execute(actor.userId),
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/** #17: 서버 지령대열 시작 (재접속 시 부재 중 다음 단계 자동 따라잡기) */
export async function startServerCommandQueueAction(input: {
  squadId: string;
  commands: ReadonlyArray<SquadQueueCommandItem>;
}): Promise<ActionResult<WorldSnapshotDto>> {
  try {
    const parsed = z
      .object({
        squadId: z.string().uuid(),
        commands: z
          .array(
            z.object({
              id: z.string().min(1),
              type: z.enum(["MOVE", "GARRISON", "OCCUPY", "SIEGE", "MINE", "MOBILIZE"]),
              targetQ: z.number().int().min(0).max(119),
              targetR: z.number().int().min(0).max(119),
              targetLabel: z.string().max(80),
              onRoad: z.boolean().optional(),
            })
          )
          .min(1)
          .max(3),
      })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "지령대열 명령 입력값이 올바르지 않습니다." };

    const seqCheck = validateCommandQueueSequence(parsed.data.commands);
    if (!seqCheck.ok) return { ok: false, error: seqCheck.reason };

    const { container, actor, db, seasonId, player } = await resolveAuthenticatedPlayer();
    const { data: squad } = await db
      .schema("vertical_game")
      .from("squads")
      .select("id, player_id, status, current_q, current_r")
      .eq("id", parsed.data.squadId)
      .eq("player_id", player.id)
      .maybeSingle();
    if (!squad) return { ok: false, error: "본인 소유 부대만 지령대열을 시작할 수 있습니다." };

    const first = parsed.data.commands[0]!;
    const originQ = squad.status === "GARRISONED" ? Number(squad.current_q) : player.home_q;
    const originR = squad.status === "GARRISONED" ? Number(squad.current_r) : player.home_r;
    if (originQ === first.targetQ && originR === first.targetR) {
      return { ok: false, error: "첫 번째 지령이 현재 부대 위치와 동일한 타일입니다." };
    }

    const dist = Math.max(1, Math.abs(originQ - first.targetQ) + Math.abs(originR - first.targetR));
    const staminaCost = calculateQueueStepStaminaCost(dist, first.type);
    const durationSec = calculateUnifiedMarchDurationSeconds({
      distanceTiles: dist,
      onRoad: Boolean(first.onRoad),
      speedMultiplier: 1,
    });

    const { error: dispatchErr } = await db
      .schema("vertical_game")
      .rpc("rpc_dispatch_march_atomic", {
        p_player_id: player.id,
        p_squad_id: parsed.data.squadId,
        p_target_q: first.targetQ,
        p_target_r: first.targetR,
        p_action_type: first.type === "SIEGE" ? "SIEGE" : "OCCUPY",
        p_command_type: first.type,
        p_stamina_cost: staminaCost,
        p_duration_sec: durationSec,
        p_predicted_json: {},
        p_intercept_target_march_id: null,
      });
    if (dispatchErr) return { ok: false, error: dispatchErr.message };

    // 2개 이상 예약된 경우만 대열 영속 저장 (1개면 마지막 명령 시작 즉시 대열 종료 규칙 E-15)
    if (parsed.data.commands.length > 1) {
      await db.schema("vertical_game").from("squad_command_queues").upsert({
        squad_id: parsed.data.squadId,
        season_id: seasonId,
        player_id: player.id,
        commands_json: parsed.data.commands,
        current_index: 0,
        status: "RUNNING",
        updated_at: new Date().toISOString(),
      });
    } else {
      await db
        .schema("vertical_game")
        .from("squad_command_queues")
        .delete()
        .eq("squad_id", parsed.data.squadId);
    }

    return { ok: true, data: await container.getWorldSnapshot.execute(actor.userId) };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/** #3 · #17: 서버 지령대열 전용 중단 + 전보 기록 */
export async function abortServerCommandQueueAction(input: {
  squadId: string;
}): Promise<ActionResult<WorldSnapshotDto>> {
  try {
    const parsed = z.object({ squadId: z.string().uuid() }).safeParse(input);
    if (!parsed.success) return { ok: false, error: "부대 ID가 올바르지 않습니다." };

    const { container, actor, db, seasonId, player } = await resolveAuthenticatedPlayer();
    const { data: squad } = await db
      .schema("vertical_game")
      .from("squads")
      .select("id, name, current_q, current_r")
      .eq("id", parsed.data.squadId)
      .eq("player_id", player.id)
      .maybeSingle();
    if (!squad) return { ok: false, error: "본인 소유 부대만 중단할 수 있습니다." };

    await db
      .schema("vertical_game")
      .from("squad_command_queues")
      .delete()
      .eq("squad_id", parsed.data.squadId)
      .eq("player_id", player.id);

    await db.schema("vertical_game").from("battle_reports").insert({
      season_id: seasonId,
      attacker_player_id: player.id,
      defender_player_id: null,
      target_q: Number(squad.current_q ?? player.home_q),
      target_r: Number(squad.current_r ?? player.home_r),
      outcome: "DRAW",
      attacker_losses: 0,
      defender_losses: 0,
      siege_damage: 0,
      rounds_json: [],
      summary: `[지령대열 중단] ${String(squad.name)} 예약 대열을 수동 중단했습니다. 진행 중 행군은 유지됩니다.`,
    });

    return { ok: true, data: await container.getWorldSnapshot.execute(actor.userId) };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/** #19: 공유 시즌 종료 정산 실행 (랭킹 · 동맹 기여 · 인간 소유 성채만 기부 확정) */
export async function finalizeSeasonSettlementAction(): Promise<
  ActionResult<{ readonly summary: string; readonly snapshot: WorldSnapshotDto }>
> {
  try {
    const { container, actor, db, seasonId } = await resolveAuthenticatedPlayer();
    const { data, error } = await db
      .schema("vertical_game")
      .rpc("rpc_finalize_season_settlement_atomic", { p_season_id: seasonId });
    if (error) return { ok: false, error: error.message };

    const payload = (data ?? {}) as { summary?: string };
    const snapshot = await container.getWorldSnapshot.execute(actor.userId);
    const me = snapshot.myPlayer;
    let officialBreakdown = "";
    if (me) {
      const myAlliance = me.allianceId
        ? snapshot.alliances.find((a) => a.id === me.allianceId) ?? null
        : null;
      const allianceScore = myAlliance
        ? snapshot.cities
            .filter((c) => c.ownerAllianceId === myAlliance.id)
            .reduce((sum, c) => sum + (c.tier === 1 ? 200 : c.tier === 2 ? 100 : 50), 0) +
          myAlliance.memberCount * 10
        : 0;
      const settlement = evaluateSeasonSettlementScore({
        personalRawScore: Math.max(0, Number(me.meritPoints ?? 0)),
        allianceRawScore: allianceScore,
        leftAlliance: !myAlliance,
      });
      officialBreakdown = ` · [80:20 정산] 총점 ${settlement.totalScore.toLocaleString()} (개인 80% ${settlement.personalWeighted.toLocaleString()} + 동맹 20% ${settlement.allianceWeighted.toLocaleString()})`;
    }

    return {
      ok: true,
      data: {
        summary: `${payload.summary ?? "시즌 종료 정산이 완료되었습니다."}${officialBreakdown}`,
        snapshot,
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/** #19: 다음 시즌 사전 등록 DB 영속 저장 */
export async function preregisterNextSeasonAction(): Promise<ActionResult<WorldSnapshotDto>> {
  try {
    const { container, actor, db, player } = await resolveAuthenticatedPlayer();
    const { error } = await db
      .schema("vertical_game")
      .rpc("rpc_preregister_next_season_atomic", { p_player_id: player.id });
    if (error) return { ok: false, error: error.message };

    return { ok: true, data: await container.getWorldSnapshot.execute(actor.userId) };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/** 천하결전식 내성 토지 상태(레벨·자원 변환·일일 둔전) + 자원·무장 성장·부대 병력 Supabase DB 영구 동기화 */
export async function syncInnerCastleLandAction(input: {
  readonly levels: Record<string, number>;
  readonly types: Record<string, string>;
  readonly tuntianUsed: number;
  readonly tuntianDayKey: string;
  readonly resources?: {
    readonly food: number;
    readonly wood: number;
    readonly stone: number;
    readonly iron: number;
    readonly gold: number;
  };
  readonly hourlyRates?: {
    readonly food: number;
    readonly wood: number;
    readonly stone: number;
    readonly iron: number;
  };
  readonly woundedTroops?: number;
  readonly generalUpdates?: ReadonlyArray<{
    readonly pgId: string;
    readonly level: number;
    readonly exp: number;
    readonly stamina: number;
  }>;
  readonly squadUpdate?: {
    readonly squadId: string;
    readonly troopsCount: number;
  } | null;
}): Promise<ActionResult<WorldSnapshotDto>> {
  try {
    const parsed = z
      .object({
        levels: z.record(z.string(), z.number().int().min(0).max(6)),
        types: z.record(z.string(), z.enum(["FOOD", "WOOD", "STONE", "IRON"])),
        tuntianUsed: z.number().int().min(0).max(20),
        tuntianDayKey: z.string().min(8).max(16),
        resources: z
          .object({
            food: z.number().min(0),
            wood: z.number().min(0),
            stone: z.number().min(0),
            iron: z.number().min(0),
            gold: z.number().min(0),
          })
          .optional(),
        hourlyRates: z
          .object({
            food: z.number().min(0),
            wood: z.number().min(0),
            stone: z.number().min(0),
            iron: z.number().min(0),
          })
          .optional(),
        woundedTroops: z.number().int().min(0).optional(),
        generalUpdates: z
          .array(
            z.object({
              pgId: z.string().uuid(),
              level: z.number().int().min(1).max(50),
              exp: z.number().int().min(0),
              stamina: z.number().int().min(0).max(240),
            })
          )
          .max(6)
          .optional(),
        squadUpdate: z
          .object({
            squadId: z.string().uuid(),
            troopsCount: z.number().int().min(0),
          })
          .nullable()
          .optional(),
      })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "내성 토지 동기화 입력값이 올바르지 않습니다." };

    const { container, actor, db, player } = await resolveAuthenticatedPlayer();
    const { data: currentRow } = await db
      .schema("vertical_game")
      .from("players")
      .select("buildings_json")
      .eq("id", player.id)
      .maybeSingle();

    const prevBuildings =
      currentRow?.buildings_json && typeof currentRow.buildings_json === "object"
        ? (currentRow.buildings_json as Record<string, unknown>)
        : {};
    const nextBuildings = {
      ...prevBuildings,
      inner_land: {
        levels: parsed.data.levels,
        types: parsed.data.types,
        tuntianUsed: parsed.data.tuntianUsed,
        tuntianDayKey: parsed.data.tuntianDayKey,
      },
    };

    const playerPatch: Record<string, unknown> = {
      buildings_json: nextBuildings,
      last_synced_at: new Date().toISOString(),
    };
    if (parsed.data.resources) {
      playerPatch.food = Math.floor(parsed.data.resources.food);
      playerPatch.wood = Math.floor(parsed.data.resources.wood);
      playerPatch.stone = Math.floor(parsed.data.resources.stone);
      playerPatch.iron = Math.floor(parsed.data.resources.iron);
      playerPatch.gold = Math.floor(parsed.data.resources.gold);
    }
    if (parsed.data.hourlyRates) {
      playerPatch.hourly_food_rate = Math.floor(parsed.data.hourlyRates.food);
      playerPatch.hourly_wood_rate = Math.floor(parsed.data.hourlyRates.wood);
      playerPatch.hourly_stone_rate = Math.floor(parsed.data.hourlyRates.stone);
      playerPatch.hourly_iron_rate = Math.floor(parsed.data.hourlyRates.iron);
    }
    if (typeof parsed.data.woundedTroops === "number") {
      playerPatch.wounded_troops = parsed.data.woundedTroops;
    }

    const { error: pErr } = await db
      .schema("vertical_game")
      .from("players")
      .update(playerPatch)
      .eq("id", player.id);
    if (pErr) return { ok: false, error: pErr.message };

    if (parsed.data.generalUpdates && parsed.data.generalUpdates.length > 0) {
      await Promise.all(
        parsed.data.generalUpdates.map((g) =>
          db
            .schema("vertical_game")
            .from("player_generals")
            .update({ level: g.level, exp: g.exp, stamina: g.stamina })
            .eq("id", g.pgId)
            .eq("player_id", player.id)
        )
      );
    }

    if (parsed.data.squadUpdate) {
      await db
        .schema("vertical_game")
        .from("squads")
        .update({ troops_count: parsed.data.squadUpdate.troopsCount })
        .eq("id", parsed.data.squadUpdate.squadId)
        .eq("player_id", player.id);
    }

    return { ok: true, data: await container.getWorldSnapshot.execute(actor.userId) };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/** #4: 비공개 테스트 시즌방 생성 (방 코드는 런타임 랜덤 생성 · 레포 미커밋) */
export async function createPrivateRoomAction(input: {
  name?: string;
}): Promise<
  ActionResult<{ readonly roomCode: string; readonly name: string; readonly snapshot: WorldSnapshotDto }>
> {
  try {
    const parsed = z.object({ name: z.string().trim().max(24).optional() }).safeParse(input);
    if (!parsed.success) return { ok: false, error: "방 이름은 24자 이하로 입력하세요." };

    const { container, actor, db, player } = await resolveAuthenticatedPlayer();
    const { data, error } = await db.schema("vertical_game").rpc("rpc_create_private_room_atomic", {
      p_player_id: player.id,
      p_name: parsed.data.name ?? `${player.nickname} 테스트방`,
    });
    if (error) return { ok: false, error: error.message };

    const payload = (data ?? {}) as { room_code?: string; name?: string };
    return {
      ok: true,
      data: {
        roomCode: String(payload.room_code ?? ""),
        name: String(payload.name ?? "비공개 테스트방"),
        snapshot: await container.getWorldSnapshot.execute(actor.userId),
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/** #4: 비공개 테스트 시즌방 코드로 참가 */
export async function joinPrivateRoomAction(input: {
  code: string;
}): Promise<
  ActionResult<{ readonly roomCode: string; readonly name: string; readonly snapshot: WorldSnapshotDto }>
> {
  try {
    const parsed = z
      .object({
        code: z.string().trim().min(4, "방 코드를 입력하세요.").max(12),
      })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "방 코드 오류" };

    const { container, actor, db, player } = await resolveAuthenticatedPlayer();
    const { data, error } = await db.schema("vertical_game").rpc("rpc_join_private_room_atomic", {
      p_player_id: player.id,
      p_code: parsed.data.code,
    });
    if (error) return { ok: false, error: error.message };

    const payload = (data ?? {}) as { room_code?: string; name?: string };
    return {
      ok: true,
      data: {
        roomCode: String(payload.room_code ?? parsed.data.code.toUpperCase()),
        name: String(payload.name ?? "비공개 테스트방"),
        snapshot: await container.getWorldSnapshot.execute(actor.userId),
      },
    };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/** #4: 비공개 테스트 시즌방 퇴장 (공개 시즌 복귀) */
export async function leavePrivateRoomAction(): Promise<ActionResult<WorldSnapshotDto>> {
  try {
    const { container, actor, db, player } = await resolveAuthenticatedPlayer();
    const { error } = await db
      .schema("vertical_game")
      .rpc("rpc_leave_private_room_atomic", { p_player_id: player.id });
    if (error) return { ok: false, error: error.message };

    return { ok: true, data: await container.getWorldSnapshot.execute(actor.userId) };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

/** #14: 연참·천하무쌍 월드 인월드 배너 공유 브로드캐스트 */
export async function broadcastKillStreakAction(input: {
  streakCount: number;
  isMusou: boolean;
  q: number;
  r: number;
}): Promise<ActionResult<WorldSnapshotDto>> {
  try {
    const parsed = z
      .object({
        streakCount: z.number().int().min(3).max(99),
        isMusou: z.boolean(),
        q: z.number().int().min(0).max(119),
        r: z.number().int().min(0).max(119),
      })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "연참 브로드캐스트 입력 오류" };

    const { container, actor, db, player } = await resolveAuthenticatedPlayer();
    const { error } = await db
      .schema("vertical_game")
      .rpc("rpc_broadcast_kill_streak_atomic", {
        p_player_id: player.id,
        p_streak_count: parsed.data.streakCount,
        p_is_musou: parsed.data.isMusou,
        p_q: parsed.data.q,
        p_r: parsed.data.r,
      });
    if (error) return { ok: false, error: error.message };

    return { ok: true, data: await container.getWorldSnapshot.execute(actor.userId) };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}
