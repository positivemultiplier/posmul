import type {
  BattleReportEntity,
  MarchActionType,
  MarchEntity,
} from "@/domain/entities/game-models";
import type { ICitySiegeRepository, IMarchRepository } from "@/domain/ports/repositories";
import type { BattleSimulationResult } from "@/domain/services/battle-simulator.service";
import { getGameAdminClient } from "../supabase/admin";
import {
  mapBattleReport,
  mapMarch,
  type DbBattleReportRow,
  type DbMarchRow,
} from "./mappers";

export class SupabaseMarchRepository implements IMarchRepository, ICitySiegeRepository {
  async getActiveMarches(seasonId: string): Promise<MarchEntity[]> {
    const db = getGameAdminClient();
    const { data, error } = await db
      .schema("vertical_game")
      .from("marches")
      .select("*")
      .eq("season_id", seasonId)
      .eq("status", "MARCHING")
      .order("arrives_at");

    if (error) throw new Error(`행군 목록 조회 실패: ${error.message}`);
    const marches = ((data ?? []) as DbMarchRow[]).map(mapMarch);
    if (marches.length === 0) return marches;

    // 행군 중인 부대들의 주장 장수 얼굴(초상화) 일괄 조회
    const squadIds = Array.from(new Set(marches.map((m) => m.squadId)));
    const { data: squadRows } = await db
      .schema("vertical_game")
      .from("squads")
      .select("id, commander_pg_id")
      .in("id", squadIds);

    const pgIds = Array.from(
      new Set(
        ((squadRows ?? []) as Array<{ id: string; commander_pg_id: string | null }>)
          .map((s) => s.commander_pg_id)
          .filter((id): id is string => Boolean(id))
      )
    );
    if (pgIds.length === 0) return marches;

    const { data: pgRows } = await db
      .schema("vertical_game")
      .from("player_generals")
      .select("id, general_id")
      .in("id", pgIds);

    const genIds = Array.from(
      new Set(((pgRows ?? []) as Array<{ id: string; general_id: string }>).map((p) => p.general_id))
    );
    const { data: genRows } = await db
      .schema("vertical_game")
      .from("generals")
      .select("id, name, portrait_url, rarity")
      .in("id", genIds);

    const genById = new Map(
      ((genRows ?? []) as Array<{ id: string; name: string; portrait_url: string | null; rarity: number }>).map(
        (g) => [g.id, g]
      )
    );
    const pgToGen = new Map<string, { name: string; portrait_url: string | null; rarity: number }>();
    for (const pg of (pgRows ?? []) as Array<{ id: string; general_id: string }>) {
      const g = genById.get(pg.general_id);
      if (g) pgToGen.set(pg.id, g);
    }
    const squadToGen = new Map<string, { name: string; portrait_url: string | null; rarity: number }>();
    for (const s of (squadRows ?? []) as Array<{ id: string; commander_pg_id: string | null }>) {
      if (s.commander_pg_id) {
        const g = pgToGen.get(s.commander_pg_id);
        if (g) squadToGen.set(s.id, g);
      }
    }

    return marches.map((m) => {
      const g = squadToGen.get(m.squadId);
      return {
        ...m,
        commanderName: g?.name ?? null,
        commanderPortraitUrl: g?.portrait_url ?? null,
        commanderRarity: g?.rarity ?? null,
      };
    });
  }

  async getArrivedMarches(seasonId: string, nowIso: string): Promise<MarchEntity[]> {
    const db = getGameAdminClient();
    const { data, error } = await db
      .schema("vertical_game")
      .from("marches")
      .select("*")
      .eq("season_id", seasonId)
      .eq("status", "MARCHING")
      .lte("arrives_at", nowIso)
      .order("arrives_at");

    if (error) throw new Error(`도착 행군 조회 실패: ${error.message}`);
    return ((data ?? []) as DbMarchRow[]).map(mapMarch);
  }

  async createMarch(params: {
    readonly seasonId: string;
    readonly playerId: string;
    readonly squadId: string;
    readonly actionType: MarchActionType;
    readonly originQ: number;
    readonly originR: number;
    readonly targetQ: number;
    readonly targetR: number;
    readonly arrivesAt: string;
    readonly staminaCost?: number;
    readonly durationSec?: number;
    readonly commandType?: string;
    readonly predictedJson?: MarchEntity["predictedJson"];
  }): Promise<MarchEntity> {
    const db = getGameAdminClient();

    const fallbackSec = Math.max(
      1,
      Math.round((Date.parse(params.arrivesAt) - Date.now()) / 1000)
    );
    const durationSec = Math.max(0.5, params.durationSec ?? fallbackSec);
    const staminaCost = Math.max(0, Math.round(params.staminaCost ?? 17));

    // #8 · #18: 행군 생성 + 장수 체력 1회 차감 + 소유권 검증을 서버 원자 RPC로 통합 처리
    const { data: rpcRes, error: rpcErr } = await db
      .schema("vertical_game")
      .rpc("rpc_dispatch_march_atomic", {
        p_player_id: params.playerId,
        p_squad_id: params.squadId,
        p_target_q: params.targetQ,
        p_target_r: params.targetR,
        p_action_type: params.actionType,
        p_command_type: params.commandType ?? params.actionType,
        p_stamina_cost: staminaCost,
        p_duration_sec: durationSec,
        p_predicted_json: params.predictedJson ?? {},
        p_intercept_target_march_id: null,
      });

    if (rpcErr || !rpcRes) {
      throw new Error(rpcErr?.message ?? "행군 원자 등록 실패");
    }

    const marchId = (rpcRes as { march_id?: string }).march_id;
    if (!marchId) throw new Error("생성된 행군 ID를 확인할 수 없습니다.");

    const { data: marchRow, error: fetchErr } = await db
      .schema("vertical_game")
      .from("marches")
      .select("*")
      .eq("id", marchId)
      .single();

    if (fetchErr || !marchRow) {
      throw new Error(`생성된 행군 조회 실패: ${fetchErr?.message ?? "unknown"}`);
    }
    return mapMarch(marchRow as DbMarchRow);
  }

  async applyBattleAndCaptureAtomic(params: {
    readonly marchId: string;
    readonly battle: BattleSimulationResult;
    readonly newGarrisonPower: number;
  }): Promise<{
    readonly alreadyResolved: boolean;
    readonly reportId?: string;
    readonly captured?: boolean;
    readonly cityCaptured?: boolean;
  }> {
    const db = getGameAdminClient();
    const { data, error } = await db.schema("vertical_game").rpc("rpc_apply_battle_and_capture", {
      p_march_id: params.marchId,
      p_outcome: params.battle.outcome,
      p_attacker_losses: params.battle.attackerLosses,
      p_defender_losses: params.battle.defenderLosses,
      p_siege_damage: params.battle.siegeDamage,
      p_rounds_json: {
        rounds: params.battle.rounds,
        telemetry: params.battle.telemetry ?? null,
      },
      p_summary: params.battle.summary,
      p_new_garrison_power: params.newGarrisonPower,
    });

    if (error) throw new Error(`전투 결과 원자 반영 실패: ${error.message}`);
    const payload = (data ?? {}) as {
      already_resolved?: boolean;
      report_id?: string;
      captured?: boolean;
      city_captured?: boolean;
    };

    return {
      alreadyResolved: Boolean(payload.already_resolved),
      reportId: payload.report_id,
      captured: payload.captured,
      cityCaptured: payload.city_captured,
    };
  }

  async completeReturnMarchAtomic(marchId: string): Promise<{ readonly alreadyResolved: boolean }> {
    const db = getGameAdminClient();
    const { data, error } = await db
      .schema("vertical_game")
      .rpc("rpc_complete_return_march", { p_march_id: marchId });

    if (error) throw new Error(`귀환 행군 완료 반영 실패: ${error.message}`);
    const payload = (data ?? {}) as { already_resolved?: boolean };
    return { alreadyResolved: Boolean(payload.already_resolved) };
  }

  async getRecentBattleReports(playerId: string, limit: number): Promise<BattleReportEntity[]> {
    const db = getGameAdminClient();
    const { data, error } = await db
      .schema("vertical_game")
      .from("battle_reports")
      .select("*")
      .or(`attacker_player_id.eq.${playerId},defender_player_id.eq.${playerId}`)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error) throw new Error(`전투 리포트 조회 실패: ${error.message}`);
    return ((data ?? []) as DbBattleReportRow[]).map(mapBattleReport);
  }

  async confirmCityDonationHoldAtomic(cityId: string): Promise<{
    readonly confirmed: boolean;
    readonly cityName?: string;
    readonly winnerLabel?: string;
    readonly bountyTitle?: string;
  }> {
    const db = getGameAdminClient();
    const { data, error } = await db
      .schema("vertical_game")
      .rpc("rpc_confirm_city_donation_hold", { p_city_id: cityId });

    if (error) throw new Error(`기부 성채 수성 확정 실패: ${error.message}`);
    const payload = (data ?? {}) as {
      confirmed?: boolean;
      city_name?: string;
      winner_label?: string;
      bounty_title?: string;
    };
    return {
      confirmed: Boolean(payload.confirmed),
      cityName: payload.city_name,
      winnerLabel: payload.winner_label,
      bountyTitle: payload.bounty_title,
    };
  }
}
