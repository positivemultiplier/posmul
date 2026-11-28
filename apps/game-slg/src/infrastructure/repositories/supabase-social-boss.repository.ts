import type {
  AllianceRallyEntity,
  ChatChannel,
  ChatMessageEntity,
  WorldBossEntity,
} from "@/domain/entities/game-models";
import type { ISocialAndBossRepository } from "@/domain/ports/repositories";
import { getGameAdminClient } from "../supabase/admin";

interface DbChatMessageRow {
  id: string;
  season_id: string;
  channel: ChatChannel;
  alliance_id: string | null;
  sender_player_id: string | null;
  sender_nickname: string;
  sender_tag: string | null;
  message: string;
  created_at: string;
}

interface DbWorldBossRow {
  id: string;
  season_id: string;
  code: string;
  name: string;
  title: string;
  level: number;
  q: number;
  r: number;
  current_hp: number;
  max_hp: number;
  reward_item_code: string;
  status: "ALIVE" | "DEFEATED";
  respawn_at: string | null;
  last_killer_name: string | null;
}

interface DbAllianceRallyRow {
  id: string;
  season_id: string;
  alliance_id: string;
  leader_player_id: string;
  target_q: number;
  target_r: number;
  target_name: string;
  target_boss_id: string | null;
  target_city_id: string | null;
  launches_at: string;
  status: "GATHERING" | "LAUNCHED" | "RESOLVED" | "CANCELLED";
}

interface DbRallyMemberRow {
  rally_id: string;
  player_id: string;
  troops_count: number;
}

function mapChatMessage(row: DbChatMessageRow): ChatMessageEntity {
  return {
    id: row.id,
    seasonId: row.season_id,
    channel: row.channel,
    allianceId: row.alliance_id,
    senderPlayerId: row.sender_player_id,
    senderNickname: row.sender_nickname,
    senderTag: row.sender_tag,
    message: row.message,
    createdAt: row.created_at,
  };
}

function mapWorldBoss(row: DbWorldBossRow): WorldBossEntity {
  return {
    id: row.id,
    seasonId: row.season_id,
    code: row.code,
    name: row.name,
    title: row.title,
    level: row.level,
    q: row.q,
    r: row.r,
    currentHp: row.current_hp,
    maxHp: row.max_hp,
    rewardItemCode: row.reward_item_code,
    status: row.status,
    respawnAt: row.respawn_at,
    lastKillerName: row.last_killer_name,
  };
}

/** 실시간 채팅 · 중원 4대 월드 보스 · 천하대세 · 연맹 공성 집결 인프라 어댑터 */
export class SupabaseSocialBossRepository implements ISocialAndBossRepository {
  async getRecentChatMessages(
    seasonId: string,
    allianceId: string | null,
    limit: number
  ): Promise<ChatMessageEntity[]> {
    const db = getGameAdminClient();
    const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));

    let query = db
      .schema("vertical_game")
      .from("chat_messages")
      .select("*")
      .eq("season_id", seasonId);

    if (allianceId) {
      query = query.or(
        `channel.in.(WORLD,SYSTEM),and(channel.eq.ALLIANCE,alliance_id.eq.${allianceId})`
      );
    } else {
      query = query.in("channel", ["WORLD", "SYSTEM"]);
    }

    const { data, error } = await query
      .order("created_at", { ascending: false })
      .limit(safeLimit);

    if (error) throw new Error(`채팅 목록 조회 실패: ${error.message}`);
    return ((data ?? []) as DbChatMessageRow[]).map(mapChatMessage).reverse();
  }

  async postChatMessage(params: {
    readonly playerId: string;
    readonly channel: "WORLD" | "ALLIANCE";
    readonly message: string;
  }): Promise<void> {
    const db = getGameAdminClient();
    const { error } = await db.schema("vertical_game").rpc("rpc_post_chat_message", {
      p_player_id: params.playerId,
      p_channel: params.channel,
      p_message: params.message,
    });
    if (error) throw new Error(error.message);
  }

  async getWorldBosses(seasonId: string): Promise<WorldBossEntity[]> {
    const db = getGameAdminClient();
    const { data, error } = await db
      .schema("vertical_game")
      .from("world_bosses")
      .select("*")
      .eq("season_id", seasonId)
      .order("level", { ascending: true });

    if (error) throw new Error(`월드 보스 조회 실패: ${error.message}`);
    const nowMs = Date.now();
    const rows = (data ?? []) as DbWorldBossRow[];
    const result: WorldBossEntity[] = [];

    for (const row of rows) {
      const dueRespawn =
        row.status === "DEFEATED" &&
        row.respawn_at !== null &&
        new Date(row.respawn_at).getTime() <= nowMs;

      if (dueRespawn) {
        await db
          .schema("vertical_game")
          .from("world_bosses")
          .update({
            status: "ALIVE",
            current_hp: row.max_hp,
            respawn_at: null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", row.id);

        result.push(
          mapWorldBoss({
            ...row,
            status: "ALIVE",
            current_hp: row.max_hp,
            respawn_at: null,
          })
        );
      } else {
        result.push(mapWorldBoss(row));
      }
    }
    return result;
  }

  async attackWorldBossAtomic(params: {
    readonly playerId: string;
    readonly bossId: string;
    readonly squadId: string;
  }): Promise<{
    readonly damage: number;
    readonly defeated: boolean;
    readonly rewardItemCode: string | null;
    readonly summary: string;
  }> {
    const db = getGameAdminClient();
    const { data, error } = await db.schema("vertical_game").rpc("rpc_attack_world_boss_atomic", {
      p_player_id: params.playerId,
      p_boss_id: params.bossId,
      p_squad_id: params.squadId,
    });
    if (error) throw new Error(error.message);

    const payload = (data ?? {}) as {
      boss_name?: string;
      damage?: number;
      remaining_hp?: number;
      max_hp?: number;
      defeated?: boolean;
      losses?: number;
      wounded_recovered?: number;
      exp_gain?: number;
      tactic_points_gain?: number;
      dropped_item_code?: string | null;
    };

    const bossName = payload.boss_name ?? "중원 보스";
    const damage = Number(payload.damage ?? 0);
    const defeated = Boolean(payload.defeated);
    const losses = Number(payload.losses ?? 0);
    const wounded = Number(payload.wounded_recovered ?? 0);
    const expGain = Number(payload.exp_gain ?? 0);
    const tpGain = Number(payload.tactic_points_gain ?? 0);
    const remHp = Number(payload.remaining_hp ?? 0);
    const maxHp = Number(payload.max_hp ?? 0);
    const rewardItemCode = payload.dropped_item_code ?? null;

    const summary = defeated
      ? `[${bossName}] 토벌 성공! 피해 ${damage.toLocaleString()} · 5★ 전설 보물 획득 · 전법점 +${tpGain} · 장수 EXP +${expGain} (손실 ${losses}, 부상병 ${wounded} 회수)`
      : `[${bossName}] 강습! 피해 ${damage.toLocaleString()} (잔여 HP ${remHp.toLocaleString()}/${maxHp.toLocaleString()}) · 전법점 +${tpGain} · 장수 EXP +${expGain} (손실 ${losses}, 부상병 ${wounded} 회수)`;

    return { damage, defeated, rewardItemCode, summary };
  }

  async claimChronicleAtomic(params: {
    readonly playerId: string;
    readonly chapterId: string;
    readonly gold: number;
    readonly tacticPoints: number;
    readonly troops: number;
  }): Promise<void> {
    const db = getGameAdminClient();
    const { error } = await db.schema("vertical_game").rpc("rpc_claim_chronicle_atomic", {
      p_player_id: params.playerId,
      p_chapter_id: params.chapterId,
      p_gold: params.gold,
      p_tactic_points: params.tacticPoints,
      p_troops: params.troops,
    });
    if (error) throw new Error(error.message);
  }

  async getActiveRallies(seasonId: string): Promise<AllianceRallyEntity[]> {
    const db = getGameAdminClient();
    const { data, error } = await db
      .schema("vertical_game")
      .from("alliance_rallies")
      .select("*")
      .eq("season_id", seasonId)
      .in("status", ["GATHERING", "LAUNCHED"])
      .order("launches_at", { ascending: true });

    if (error) throw new Error(`연맹 집결 조회 실패: ${error.message}`);
    const rallies = (data ?? []) as DbAllianceRallyRow[];
    if (rallies.length === 0) return [];

    const rallyIds = rallies.map((r) => r.id);
    const allianceIds = Array.from(new Set(rallies.map((r) => r.alliance_id)));
    const leaderIds = Array.from(new Set(rallies.map((r) => r.leader_player_id)));

    const [membersRes, alliancesRes, leadersRes] = await Promise.all([
      db
        .schema("vertical_game")
        .from("alliance_rally_members")
        .select("rally_id, player_id, troops_count")
        .in("rally_id", rallyIds),
      db.schema("vertical_game").from("alliances").select("id, tag").in("id", allianceIds),
      db.schema("vertical_game").from("players").select("id, nickname").in("id", leaderIds),
    ]);

    const tagByAlliance = new Map(
      ((alliancesRes.data ?? []) as Array<{ id: string; tag: string }>).map((a) => [a.id, a.tag])
    );
    const nickByLeader = new Map(
      ((leadersRes.data ?? []) as Array<{ id: string; nickname: string }>).map((p) => [
        p.id,
        p.nickname,
      ])
    );

    const membersByRally = new Map<string, DbRallyMemberRow[]>();
    for (const m of (membersRes.data ?? []) as DbRallyMemberRow[]) {
      const list = membersByRally.get(m.rally_id) ?? [];
      list.push(m);
      membersByRally.set(m.rally_id, list);
    }

    return rallies.map((r) => {
      const members = membersByRally.get(r.id) ?? [];
      const totalTroops = members.reduce((acc, m) => acc + Number(m.troops_count ?? 0), 0);
      return {
        id: r.id,
        seasonId: r.season_id,
        allianceId: r.alliance_id,
        allianceTag: tagByAlliance.get(r.alliance_id) ?? "연맹",
        leaderPlayerId: r.leader_player_id,
        leaderNickname: nickByLeader.get(r.leader_player_id) ?? "연맹장",
        targetQ: r.target_q,
        targetR: r.target_r,
        targetName: r.target_name,
        targetBossId: r.target_boss_id,
        targetCityId: r.target_city_id,
        launchesAt: r.launches_at,
        status: r.status,
        totalTroops,
        memberCount: members.length,
        memberPlayerIds: members.map((m) => m.player_id),
      };
    });
  }

  async createRallyAtomic(params: {
    readonly playerId: string;
    readonly squadId: string;
    readonly targetQ: number;
    readonly targetR: number;
    readonly targetName: string;
    readonly targetBossId?: string | null;
    readonly targetCityId?: string | null;
  }): Promise<{ readonly rallyId: string }> {
    const db = getGameAdminClient();
    const { data, error } = await db.schema("vertical_game").rpc("rpc_create_rally_atomic", {
      p_player_id: params.playerId,
      p_squad_id: params.squadId,
      p_target_q: params.targetQ,
      p_target_r: params.targetR,
      p_target_name: params.targetName,
      p_target_boss_id: params.targetBossId ?? null,
      p_target_city_id: params.targetCityId ?? null,
    });
    if (error) throw new Error(error.message);
    const payload = (data ?? {}) as { rally_id?: string };
    if (!payload.rally_id) throw new Error("집결 생성 응답이 올바르지 않습니다.");
    return { rallyId: payload.rally_id };
  }

  async joinRallyAtomic(params: {
    readonly playerId: string;
    readonly rallyId: string;
    readonly squadId: string;
  }): Promise<void> {
    const db = getGameAdminClient();
    const { error } = await db.schema("vertical_game").rpc("rpc_join_rally_atomic", {
      p_player_id: params.playerId,
      p_rally_id: params.rallyId,
      p_squad_id: params.squadId,
    });
    if (error) throw new Error(error.message);
  }

  async resolveDueRallies(seasonId: string): Promise<{ readonly resolvedCount: number }> {
    const db = getGameAdminClient();
    const { data, error } = await db.schema("vertical_game").rpc("rpc_resolve_due_rallies", {
      p_season_id: seasonId,
    });
    if (error) return { resolvedCount: 0 };
    const payload = (data ?? {}) as { resolved_rallies?: number };
    return { resolvedCount: Number(payload.resolved_rallies ?? 0) };
  }
}
