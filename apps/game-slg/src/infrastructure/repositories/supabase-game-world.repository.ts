import type {
  AllianceEntity,
  CityEntity,
  GeneralEntity,
  HexTileEntity,
  PlayerEntity,
  PrivateRoomEntity,
  SeasonConfig,
  SeasonSettlementEntity,
  SharedRoadProjectEntity,
  WorldKillStreakEntity,
} from "@/domain/entities/game-models";
import type { IGameWorldRepository } from "@/domain/ports/repositories";
import { getGameAdminClient } from "../supabase/admin";
import {
  mapAlliance,
  mapBounty,
  mapCity,
  mapGeneral,
  mapPlayer,
  mapPrivateRoom,
  mapRoadProject,
  mapSeason,
  mapSeasonSettlement,
  mapTile,
  mapWorldKillStreak,
  type DbAllianceRow,
  type DbBountyRow,
  type DbCityRow,
  type DbGeneralRow,
  type DbHexTileRow,
  type DbPlayerRow,
  type DbPrivateRoomRow,
  type DbRoadProjectRow,
  type DbSeasonRow,
  type DbSeasonSettlementRow,
  type DbWorldKillStreakRow,
} from "./mappers";

export class SupabaseGameWorldRepository implements IGameWorldRepository {
  async getActiveSeason(): Promise<SeasonConfig | null> {
    const db = getGameAdminClient();
    const { data, error } = await db
      .schema("vertical_game")
      .from("seasons")
      .select("*")
      .eq("status", "ACTIVE")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) throw new Error(`시즌 조회 실패: ${error.message}`);
    return data ? mapSeason(data as DbSeasonRow) : null;
  }

  async getTilesBySeason(seasonId: string): Promise<HexTileEntity[]> {
    const db = getGameAdminClient();
    // 1,600칸 전체 조회 (Supabase 기본 1000행 제한 우회 위해 2페이지 분할 조회)
    const [page1, page2] = await Promise.all([
      db
        .schema("vertical_game")
        .from("hex_tiles")
        .select("*")
        .eq("season_id", seasonId)
        .range(0, 999),
      db
        .schema("vertical_game")
        .from("hex_tiles")
        .select("*")
        .eq("season_id", seasonId)
        .range(1000, 1999),
    ]);

    if (page1.error) throw new Error(`타일 조회 실패(1): ${page1.error.message}`);
    if (page2.error) throw new Error(`타일 조회 실패(2): ${page2.error.message}`);

    const rows = [
      ...((page1.data ?? []) as DbHexTileRow[]),
      ...((page2.data ?? []) as DbHexTileRow[]),
    ];
    return rows.map(mapTile);
  }

  async getTile(seasonId: string, q: number, r: number): Promise<HexTileEntity | null> {
    const db = getGameAdminClient();
    const { data, error } = await db
      .schema("vertical_game")
      .from("hex_tiles")
      .select("*")
      .eq("season_id", seasonId)
      .eq("q", q)
      .eq("r", r)
      .maybeSingle();

    if (error) throw new Error(`타일 단건 조회 실패: ${error.message}`);
    return data ? mapTile(data as DbHexTileRow) : null;
  }

  async getCitiesBySeason(seasonId: string): Promise<CityEntity[]> {
    const db = getGameAdminClient();
    const [citiesRes, bountiesRes] = await Promise.all([
      db.schema("vertical_game").from("cities").select("*").eq("season_id", seasonId).order("tier"),
      db.schema("vertical_game").from("city_donation_bounties").select("*").eq("season_id", seasonId),
    ]);

    if (citiesRes.error) throw new Error(`성채 조회 실패: ${citiesRes.error.message}`);
    if (bountiesRes.error) throw new Error(`기부 현상금 조회 실패: ${bountiesRes.error.message}`);

    const bountyMap = new Map<string, ReturnType<typeof mapBounty>>();
    for (const b of (bountiesRes.data ?? []) as DbBountyRow[]) {
      bountyMap.set(b.city_id, mapBounty(b));
    }

    return ((citiesRes.data ?? []) as DbCityRow[]).map((c) =>
      mapCity(c, bountyMap.get(c.id) ?? null)
    );
  }

  async getCityById(cityId: string): Promise<CityEntity | null> {
    const db = getGameAdminClient();
    const [cityRes, bountyRes] = await Promise.all([
      db.schema("vertical_game").from("cities").select("*").eq("id", cityId).maybeSingle(),
      db
        .schema("vertical_game")
        .from("city_donation_bounties")
        .select("*")
        .eq("city_id", cityId)
        .maybeSingle(),
    ]);
    if (cityRes.error) throw new Error(`성채 단건 조회 실패: ${cityRes.error.message}`);
    if (!cityRes.data) return null;
    const bounty = bountyRes.data ? mapBounty(bountyRes.data as DbBountyRow) : null;
    return mapCity(cityRes.data as DbCityRow, bounty);
  }

  async getAllGenerals(): Promise<GeneralEntity[]> {
    const db = getGameAdminClient();
    const { data, error } = await db
      .schema("vertical_game")
      .from("generals")
      .select("*")
      .order("rarity", { ascending: false });
    if (error) throw new Error(`장수 마스터 조회 실패: ${error.message}`);
    return ((data ?? []) as DbGeneralRow[]).map(mapGeneral);
  }

  async getAllPlayersInSeason(seasonId: string): Promise<PlayerEntity[]> {
    const db = getGameAdminClient();
    const { data, error } = await db
      .schema("vertical_game")
      .from("players")
      .select("*")
      .eq("season_id", seasonId);
    if (error) throw new Error(`플레이어 목록 조회 실패: ${error.message}`);
    return ((data ?? []) as DbPlayerRow[]).map(mapPlayer);
  }

  async getAlliancesBySeason(seasonId: string): Promise<AllianceEntity[]> {
    const db = getGameAdminClient();
    const [allRes, memRes] = await Promise.all([
      db
        .schema("vertical_game")
        .from("alliances")
        .select("*")
        .eq("season_id", seasonId)
        .order("total_donated_krw", { ascending: false }),
      db.schema("vertical_game").from("alliance_members").select("alliance_id"),
    ]);

    if (allRes.error) throw new Error(`연맹 조회 실패: ${allRes.error.message}`);
    const countMap = new Map<string, number>();
    for (const m of (memRes.data ?? []) as Array<{ alliance_id: string }>) {
      countMap.set(m.alliance_id, (countMap.get(m.alliance_id) ?? 0) + 1);
    }

    return ((allRes.data ?? []) as DbAllianceRow[]).map((a) =>
      mapAlliance(a, countMap.get(a.id) ?? 0)
    );
  }

  async getRoadProjectsBySeason(seasonId: string): Promise<SharedRoadProjectEntity[]> {
    const db = getGameAdminClient();
    const { data, error } = await db
      .schema("vertical_game")
      .from("road_projects")
      .select("*")
      .eq("season_id", seasonId);
    if (error) return [];
    return ((data ?? []) as DbRoadProjectRow[]).map(mapRoadProject);
  }

  async getSeasonSettlement(seasonId: string): Promise<SeasonSettlementEntity | null> {
    const db = getGameAdminClient();
    const { data, error } = await db
      .schema("vertical_game")
      .from("season_settlements")
      .select("*")
      .eq("season_id", seasonId)
      .maybeSingle();
    if (error || !data) return null;
    return mapSeasonSettlement(data as DbSeasonSettlementRow);
  }

  async getActiveWorldKillStreaks(seasonId: string): Promise<WorldKillStreakEntity[]> {
    const db = getGameAdminClient();
    const { data, error } = await db
      .schema("vertical_game")
      .from("world_kill_streaks")
      .select("*")
      .eq("season_id", seasonId)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false })
      .limit(12);
    if (error || !data) return [];
    return (data as DbWorldKillStreakRow[]).map(mapWorldKillStreak);
  }

  async getPrivateRoomByCode(code: string): Promise<PrivateRoomEntity | null> {
    const db = getGameAdminClient();
    const { data, error } = await db
      .schema("vertical_game")
      .from("private_rooms")
      .select("*")
      .eq("code", code.trim().toUpperCase())
      .maybeSingle();
    if (error || !data) return null;
    return mapPrivateRoom(data as DbPrivateRoomRow);
  }

  async runAiFactionTick(seasonId: string): Promise<{ readonly expandedTiles: number }> {
    const db = getGameAdminClient();
    const { data, error } = await db
      .schema("vertical_game")
      .rpc("rpc_run_ai_faction_tick", { p_season_id: seasonId });
    if (error) return { expandedTiles: 0 };
    const payload = (data ?? {}) as { expanded_tiles?: number };
    return { expandedTiles: Number(payload.expanded_tiles ?? 0) };
  }
}
