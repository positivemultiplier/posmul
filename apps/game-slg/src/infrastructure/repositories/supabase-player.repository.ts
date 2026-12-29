import {
  distributeTotalTroopsByCaps,
  evaluateSquadMemberTroopChange,
  isNewbiePeriodActive,
  resolveSquadMemberTroops,
} from "@/domain/services/squad-member-troops-policy";
import { calculateSquadMaxTroopsBreakdown } from "@/domain/services/troop-capacity-policy";
import type {
  PlayerEntity,
  PlayerGeneralEntity,
  SquadEntity,
} from "@/domain/entities/game-models";
import type { IPlayerRepository } from "@/domain/ports/repositories";
import type { SquadActiveCommandQueue, SquadQueueCommandItem } from "@/domain/services/command-queue-policy";
import { buildProceduralHexTileSeed, CHEONHA_MAP_SIZE } from "@/domain/services/cheonha-s1-world.service";
import { buildStarterTerritoryCoords } from "@/domain/services/new-player-spawn-policy";
import type { BuildingKey, ResourceValues } from "@/domain/value-objects/resource-bundle";
import type { TroopType } from "@/domain/value-objects/troop-type";
import type { QuestRewardSpec } from "@/domain/services/quest-policy";
import type { FormationType } from "@/domain/services/synergy-and-formation";
import { getGameAdminClient } from "../supabase/admin";
import {
  mapGeneral,
  mapPlayer,
  mapPlayerGeneral,
  mapSquad,
  type DbGeneralRow,
  type DbPlayerGeneralRow,
  type DbPlayerRow,
  type DbSquadRow,
} from "./mappers";

const STARTER_GENERAL_CODES = [
  "GUAN_YU",
  "ZHANG_FEI",
  "SUN_SHANGXIANG",
  "GUO_JIA",
  "TAISHI_CI",
  "CHEN_GONG",
];

export class SupabasePlayerRepository implements IPlayerRepository {
  async findByUserInSeason(seasonId: string, userId: string): Promise<PlayerEntity | null> {
    const db = getGameAdminClient();
    const { data, error } = await db
      .schema("vertical_game")
      .from("players")
      .select("*")
      .eq("season_id", seasonId)
      .eq("user_id", userId)
      .maybeSingle();

    if (error) throw new Error(`군주 조회 실패: ${error.message}`);
    return data ? mapPlayer(data as DbPlayerRow) : null;
  }

  async findById(playerId: string): Promise<PlayerEntity | null> {
    const db = getGameAdminClient();
    const { data, error } = await db
      .schema("vertical_game")
      .from("players")
      .select("*")
      .eq("id", playerId)
      .maybeSingle();

    if (error) throw new Error(`군주 ID 조회 실패: ${error.message}`);
    return data ? mapPlayer(data as DbPlayerRow) : null;
  }

  async createPlayerWithStarterPack(params: {
    readonly seasonId: string;
    readonly userId: string;
    readonly nickname: string;
    readonly colorHex: string;
    readonly homeQ: number;
    readonly homeR: number;
    readonly mapSize?: number;
    readonly loungeFaction?: "WEI" | "SHU" | "WU" | null;
    readonly loungeRole?: "VANGUARD" | "ENGINEER" | "LOGISTICS" | "DEFENDER" | null;
    readonly starterGeneralCode?: string | null;
  }): Promise<PlayerEntity> {
    const db = getGameAdminClient();

    // 1. 군주 생성 (1,000 전력 스케일 · 창고 상한 50,000 · 라운지 선택 DB 영속)
    const { data: created, error: createErr } = await db
      .schema("vertical_game")
      .from("players")
      .insert({
        season_id: params.seasonId,
        user_id: params.userId,
        nickname: params.nickname,
        faction_type: "USER",
        color_hex: params.colorHex,
        home_q: params.homeQ,
        home_r: params.homeR,
        storage_cap: 50000,
        reserve_troops: 1500,
        max_reserve_troops: 3000,
        lounge_faction: params.loungeFaction ?? null,
        lounge_role: params.loungeRole ?? null,
        starter_general_code: params.starterGeneralCode ?? null,
      })
      .select("*")
      .single();

    if (createErr || !created) {
      throw new Error(`군주 생성 실패: ${createErr?.message ?? "unknown"}`);
    }

    const player = mapPlayer(created as DbPlayerRow);

    // 2. 2×2 본성 부지 4칸 + 외곽 인접 개척 발판 초기 영토 귀속 (MOD-03: 지연 실체화 선행 후 귀속)
    const effectiveMapSize = Math.max(CHEONHA_MAP_SIZE, params.mapSize ?? CHEONHA_MAP_SIZE);
    const starterCoords = buildStarterTerritoryCoords(params.homeQ, params.homeR, effectiveMapSize);
    const starterSeedRows = starterCoords
      .map((c) => buildProceduralHexTileSeed(params.seasonId, c.q, c.r, effectiveMapSize))
      .filter((seed): seed is NonNullable<typeof seed> => Boolean(seed))
      .map((seed) => ({
        season_id: seed.seasonId,
        q: seed.q,
        r: seed.r,
        terrain: seed.terrain,
        resource_type: seed.resourceType,
        resource_level: seed.resourceLevel,
        garrison_power: seed.garrisonPower,
        is_road: Boolean(seed.isRoad),
      }));
    if (starterSeedRows.length > 0) {
      await db
        .schema("vertical_game")
        .from("hex_tiles")
        .upsert(starterSeedRows, { onConflict: "season_id,q,r", ignoreDuplicates: true });
    }

    for (const c of starterCoords) {
      await db
        .schema("vertical_game")
        .from("hex_tiles")
        .update({ owner_player_id: player.id, captured_at: new Date().toISOString() })
        .eq("season_id", params.seasonId)
        .eq("q", c.q)
        .eq("r", c.r)
        .is("owner_player_id", null)
        .is("city_id", null)
        .not("terrain", "in", "(MOUNTAIN,RIVER)");
    }

    // 3. 스타터 장수 지급 (유저가 선택한 시작 무장을 1군 주장으로 최우선 배정)
    const wantedCodes = Array.from(
      new Set([
        ...(params.starterGeneralCode ? [params.starterGeneralCode] : []),
        ...STARTER_GENERAL_CODES,
      ])
    );
    const { data: genRows } = await db
      .schema("vertical_game")
      .from("generals")
      .select("id, code")
      .in("code", wantedCodes);

    const rawStarterGenerals = (genRows ?? []) as Array<{ id: string; code: string }>;
    const starterGenerals = [...rawStarterGenerals].sort((a, b) => {
      if (params.starterGeneralCode) {
        if (a.code === params.starterGeneralCode) return -1;
        if (b.code === params.starterGeneralCode) return 1;
      }
      return wantedCodes.indexOf(a.code) - wantedCodes.indexOf(b.code);
    });
    const pgInserted: Array<{ id: string; general_id: string }> = [];

    if (starterGenerals.length > 0) {
      const { data: pgRows } = await db
        .schema("vertical_game")
        .from("player_generals")
        .insert(
          starterGenerals.map((g) => ({
            season_id: params.seasonId,
            player_id: player.id,
            general_id: g.id,
            level: 3,
            stamina: 100,
          }))
        )
        .select("id, general_id");

      if (pgRows) {
        const byGeneralId = new Map(
          (pgRows as Array<{ id: string; general_id: string }>).map((row) => [row.general_id, row])
        );
        for (const g of starterGenerals) {
          const matched = byGeneralId.get(g.id);
          if (matched) pgInserted.push(matched);
        }
      }
    }

    const starterTroopByCode: Readonly<Record<string, "CAVALRY" | "SPEAR" | "ARCHER" | "SHIELD">> = {
      ZHAO_YUN: "CAVALRY",
      LU_BU: "CAVALRY",
      MA_CHAO: "CAVALRY",
      ZHOU_YU: "ARCHER",
      HUANG_ZHONG: "ARCHER",
      SUN_SHANGXIANG: "ARCHER",
      CAO_CAO: "SHIELD",
      DIAN_WEI: "SHIELD",
      GUAN_YU: "SPEAR",
      ZHANG_FEI: "SPEAR",
    };
    const squad1TroopType =
      (params.starterGeneralCode ? starterTroopByCode[params.starterGeneralCode] : undefined) ?? "SPEAR";

    // 4. 기본 3개 부대 슬롯 생성 (1,000 공정 상한 스케일 통일)
    await db
      .schema("vertical_game")
      .from("squads")
      .insert([
        {
          season_id: params.seasonId,
          player_id: player.id,
          slot_index: 1,
          name: "제1군 · 선봉대",
          troop_type: squad1TroopType,
          commander_pg_id: pgInserted[0]?.id ?? null,
          vice1_pg_id: pgInserted[1]?.id ?? null,
          vice2_pg_id: pgInserted[2]?.id ?? null,
          troops_count: 1000,
          max_troops: 1000,
          status: "IDLE",
          current_q: params.homeQ,
          current_r: params.homeR,
        },
        {
          season_id: params.seasonId,
          player_id: player.id,
          slot_index: 2,
          name: "제2군 · 공성대",
          troop_type: "SIEGE",
          commander_pg_id: pgInserted[3]?.id ?? null,
          vice1_pg_id: pgInserted[4]?.id ?? null,
          vice2_pg_id: pgInserted[5]?.id ?? null,
          troops_count: 800,
          max_troops: 1000,
          status: "IDLE",
          current_q: params.homeQ,
          current_r: params.homeR,
        },
        {
          season_id: params.seasonId,
          player_id: player.id,
          slot_index: 3,
          name: "제3군 · 예비군",
          troop_type: "CAVALRY",
          commander_pg_id: null,
          vice1_pg_id: null,
          vice2_pg_id: null,
          troops_count: 0,
          max_troops: 1000,
          status: "IDLE",
          current_q: params.homeQ,
          current_r: params.homeR,
        },
      ]);

    // 5. 신규 군주 스타터 보물 3종(의천검 · 중원 준마 · 병법입문) 지급
    await db
      .schema("vertical_game")
      .from("player_equipments")
      .insert([
        { season_id: params.seasonId, player_id: player.id, item_code: "YITIAN_SWORD", slot: "WEAPON", rarity: 4, obtained_from: "STARTER" },
        { season_id: params.seasonId, player_id: player.id, item_code: "WAR_STEED", slot: "MOUNT", rarity: 3, obtained_from: "STARTER" },
        { season_id: params.seasonId, player_id: player.id, item_code: "BASIC_TACTICS", slot: "BOOK", rarity: 3, obtained_from: "STARTER" },
      ]);

    return player;
  }

  async getPlayerGenerals(playerId: string): Promise<PlayerGeneralEntity[]> {
    const db = getGameAdminClient();
    const [pgRes, genRes] = await Promise.all([
      db.schema("vertical_game").from("player_generals").select("*").eq("player_id", playerId),
      db.schema("vertical_game").from("generals").select("*"),
    ]);

    if (pgRes.error) throw new Error(`보유 장수 조회 실패: ${pgRes.error.message}`);
    if (genRes.error) throw new Error(`장수 도감 조회 실패: ${genRes.error.message}`);

    const genMap = new Map<string, ReturnType<typeof mapGeneral>>();
    for (const g of (genRes.data ?? []) as DbGeneralRow[]) {
      genMap.set(g.id, mapGeneral(g));
    }

    const result: PlayerGeneralEntity[] = [];
    for (const row of (pgRes.data ?? []) as DbPlayerGeneralRow[]) {
      const gen = genMap.get(row.general_id);
      if (gen) result.push(mapPlayerGeneral(row, gen));
    }
    return result;
  }

  async getPlayerSquads(playerId: string): Promise<SquadEntity[]> {
    const db = getGameAdminClient();
    const { data, error } = await db
      .schema("vertical_game")
      .from("squads")
      .select("*")
      .eq("player_id", playerId)
      .order("slot_index");
    if (error) throw new Error(`부대 조회 실패: ${error.message}`);
    return ((data ?? []) as DbSquadRow[]).map(mapSquad);
  }

  async getSquadCommandQueues(playerId: string): Promise<Record<string, SquadActiveCommandQueue>> {
    const db = getGameAdminClient();
    const { data, error } = await db
      .schema("vertical_game")
      .from("squad_command_queues")
      .select("*")
      .eq("player_id", playerId)
      .eq("status", "RUNNING");
    if (error || !data) return {};

    const result: Record<string, SquadActiveCommandQueue> = {};
    for (const row of data as Array<{
      squad_id: string;
      commands_json: SquadQueueCommandItem[];
      current_index: number;
      updated_at: string;
    }>) {
      result[row.squad_id] = {
        squadId: row.squad_id,
        status: "RUNNING",
        commands: Array.isArray(row.commands_json) ? row.commands_json : [],
        currentIndex: Number(row.current_index ?? 0),
        activeMarchId: null,
        startedAtMs: Date.parse(row.updated_at) || Date.now(),
      };
    }
    return result;
  }

  async updateSquadConfig(params: {
    readonly squadId: string;
    readonly playerId: string;
    readonly troopType: TroopType;
    readonly formation: FormationType;
    readonly commanderPgId: string | null;
    readonly vice1PgId: string | null;
    readonly vice2PgId: string | null;
    readonly assignTroops: number;
    readonly commanderTroops?: number;
    readonly vice1Troops?: number;
    readonly vice2Troops?: number;
    readonly autoRefill?: boolean;
  }): Promise<SquadEntity> {
    const db = getGameAdminClient();

    const { data: squadRow, error: sErr } = await db
      .schema("vertical_game")
      .from("squads")
      .select("*")
      .eq("id", params.squadId)
      .eq("player_id", params.playerId)
      .single();

    if (sErr || !squadRow) throw new Error("부대를 찾을 수 없습니다.");
    const squad = squadRow as DbSquadRow;
    if (squad.status !== "IDLE") {
      throw new Error("행군 중인 부대는 편성을 변경할 수 없습니다.");
    }

    const { data: playerRow } = await db
      .schema("vertical_game")
      .from("players")
      .select("reserve_troops, max_reserve_troops, buildings_json, food, storage_cap, newbie_shield_until")
      .eq("id", params.playerId)
      .single();

    const pData = playerRow as {
      reserve_troops?: number;
      max_reserve_troops?: number;
      buildings_json?: Record<string, number> | null;
      food?: number | string;
      storage_cap?: number;
      newbie_shield_until?: string | null;
    } | null;
    const reserve = Number(pData?.reserve_troops ?? 0);
    const maxReserve = Number(pData?.max_reserve_troops ?? 6000);
    const currentFood = Number(pData?.food ?? 0);
    const storageCap = Number(pData?.storage_cap ?? 500000);
    const barracksLevel = Number(pData?.buildings_json?.barracks ?? 1);
    const isNewbiePeriod = isNewbiePeriodActive(pData?.newbie_shield_until);

    const allGeneralIds = Array.from(
      new Set(
        [
          squad.commander_pg_id,
          squad.vice1_pg_id,
          squad.vice2_pg_id,
          params.commanderPgId,
          params.vice1PgId,
          params.vice2PgId,
        ].filter((id): id is string => Boolean(id))
      )
    );
    const generalsById = new Map<string, { readonly id: string; readonly level: number }>();
    if (allGeneralIds.length > 0) {
      const { data: pgRows } = await db
        .schema("vertical_game")
        .from("player_generals")
        .select("id, level")
        .in("id", allGeneralIds);
      for (const row of (pgRows ?? []) as Array<{ id: string; level: number }>) {
        generalsById.set(row.id, { id: row.id, level: Number(row.level ?? 1) });
      }
    }

    const prevCapBd = calculateSquadMaxTroopsBreakdown({
      commanderPgId: squad.commander_pg_id,
      vice1PgId: squad.vice1_pg_id,
      vice2PgId: squad.vice2_pg_id,
      generalsById,
      barracksLevel,
    });
    const nextCapBd = calculateSquadMaxTroopsBreakdown({
      commanderPgId: params.commanderPgId,
      vice1PgId: params.vice1PgId,
      vice2PgId: params.vice2PgId,
      generalsById,
      barracksLevel,
    });
    const effectiveMaxTroops = nextCapBd.assignedCount > 0 ? nextCapBd.totalMaxTroops : 0;

    const prevMemberTroops = resolveSquadMemberTroops({
      squad: mapSquad(squad),
      caps: {
        commander: prevCapBd.commanderMax,
        vice1: prevCapBd.vice1Max,
        vice2: prevCapBd.vice2Max,
      },
    });

    const hasExplicitMemberInputs =
      params.commanderTroops !== undefined ||
      params.vice1Troops !== undefined ||
      params.vice2Troops !== undefined;
    const desiredMemberTroops = hasExplicitMemberInputs
      ? {
          commander: params.commanderTroops ?? 0,
          vice1: params.vice1Troops ?? 0,
          vice2: params.vice2Troops ?? 0,
        }
      : distributeTotalTroopsByCaps(params.assignTroops, {
          commander: nextCapBd.commanderMax,
          vice1: nextCapBd.vice1Max,
          vice2: nextCapBd.vice2Max,
        });

    const change = evaluateSquadMemberTroopChange({
      prevSlots: [squad.commander_pg_id, squad.vice1_pg_id, squad.vice2_pg_id],
      nextSlots: [params.commanderPgId, params.vice1PgId, params.vice2PgId],
      prevTroops: prevMemberTroops,
      desiredTroops: desiredMemberTroops,
      nextCaps: {
        commander: nextCapBd.commanderMax,
        vice1: nextCapBd.vice1Max,
        vice2: nextCapBd.vice2Max,
      },
      currentReserve: reserve,
      maxReserve,
      isNewbiePeriod,
    });
    if (!change.ok) {
      throw new Error(change.error ?? `예비병이 부족합니다. (보유 예비병: ${reserve}명)`);
    }

    const playerPatch: Record<string, unknown> = {
      reserve_troops: change.newReserve,
      updated_at: new Date().toISOString(),
    };
    if (change.foodRefund > 0) {
      playerPatch.food = Math.min(Math.max(storageCap, currentFood), currentFood + change.foodRefund);
    }
    await db
      .schema("vertical_game")
      .from("players")
      .update(playerPatch)
      .eq("id", params.playerId);

    const baseSquadPatch: Record<string, unknown> = {
      troop_type: params.troopType,
      formation: params.formation,
      commander_pg_id: params.commanderPgId,
      vice1_pg_id: params.vice1PgId,
      vice2_pg_id: params.vice2PgId,
      troops_count: change.totalFinalTroops,
      max_troops: effectiveMaxTroops,
      updated_at: new Date().toISOString(),
    };
    if (params.autoRefill !== undefined) {
      baseSquadPatch.auto_refill = params.autoRefill;
    }

    // 장수별 개별 병력 3컬럼 저장 시도 → 마이그레이션 미적용 실서버 환경에서는 즉시 기존 컬럼으로 Graceful Fallback
    let { data: updated, error: uErr } = await db
      .schema("vertical_game")
      .from("squads")
      .update({
        ...baseSquadPatch,
        commander_troops: change.finalTroops.commander,
        vice1_troops: change.finalTroops.vice1,
        vice2_troops: change.finalTroops.vice2,
      })
      .eq("id", params.squadId)
      .select("*")
      .single();

    if (uErr && /commander_troops|vice1_troops|vice2_troops|column|schema cache/i.test(uErr.message)) {
      const fallback = await db
        .schema("vertical_game")
        .from("squads")
        .update(baseSquadPatch)
        .eq("id", params.squadId)
        .select("*")
        .single();
      updated = fallback.data;
      uErr = fallback.error;
    }

    if (uErr || !updated) throw new Error(`부대 편성 저장 실패: ${uErr?.message ?? "unknown"}`);
    const mapped = mapSquad(updated as DbSquadRow);
    return {
      ...mapped,
      commanderTroops: mapped.commanderTroops ?? change.finalTroops.commander,
      vice1Troops: mapped.vice1Troops ?? change.finalTroops.vice1,
      vice2Troops: mapped.vice2Troops ?? change.finalTroops.vice2,
    };
  }

  async syncAndSpendResourcesAtomic(params: {
    readonly playerId: string;
    readonly cost: ResourceValues;
    readonly buildingKey?: BuildingKey;
    readonly recruitTroops?: number;
  }): Promise<void> {
    const db = getGameAdminClient();
    const { error } = await db.schema("vertical_game").rpc("rpc_sync_and_spend_resources", {
      p_player_id: params.playerId,
      p_food_cost: params.cost.food,
      p_wood_cost: params.cost.wood,
      p_iron_cost: params.cost.iron,
      p_stone_cost: params.cost.stone,
      p_gold_cost: params.cost.gold,
      p_building_key: params.buildingKey ?? null,
      p_recruit_troops: params.recruitTroops ?? 0,
    });

    if (error) {
      if (error.message.includes("INSUFFICIENT_RESOURCES")) {
        throw new Error("자원이 부족합니다.");
      }
      if (error.message.includes("MAX_BUILDING_LEVEL")) {
        throw new Error("이미 최대 레벨(Lv.10)에 도달한 건물입니다.");
      }
      throw new Error(`자원/내정 원자 처리 실패: ${error.message}`);
    }
  }

  async abandonTileAtomic(params: {
    readonly playerId: string;
    readonly q: number;
    readonly r: number;
  }): Promise<void> {
    const db = getGameAdminClient();
    const { error } = await db.schema("vertical_game").rpc("rpc_abandon_tile", {
      p_player_id: params.playerId,
      p_q: params.q,
      p_r: params.r,
    });
    if (error) {
      if (error.message.includes("CANNOT_ABANDON_HOME")) throw new Error("본성 타일은 포기할 수 없습니다.");
      if (error.message.includes("CANNOT_ABANDON_CITY")) throw new Error("기부 성채는 포기할 수 없습니다.");
      if (error.message.includes("NOT_TILE_OWNER")) throw new Error("본인 소유 영토만 포기할 수 있습니다.");
      throw new Error(`영토 포기 실패: ${error.message}`);
    }
    // 포기 후 is_road/building_type 잔존으로 재점령·델타 조회가 꼬이지 않도록 완전 중립화 보장
    const { data: playerRow } = await db
      .schema("vertical_game")
      .from("players")
      .select("season_id")
      .eq("id", params.playerId)
      .maybeSingle();
    if (playerRow?.season_id) {
      await db
        .schema("vertical_game")
        .from("hex_tiles")
        .update({
          owner_player_id: null,
          owner_alliance_id: null,
          is_road: false,
          building_type: "NONE",
          captured_at: null,
        })
        .eq("season_id", playerRow.season_id)
        .eq("q", params.q)
        .eq("r", params.r)
        .is("city_id", null);
    }
  }

  async gachaRecruitAtomic(params: {
    readonly playerId: string;
    readonly goldCost: number;
    readonly pickedGeneralIds: ReadonlyArray<string>;
    readonly newPityCount: number;
  }): Promise<Array<{ readonly generalId: string; readonly isDuplicate: boolean }>> {
    const db = getGameAdminClient();
    const { data, error } = await db.schema("vertical_game").rpc("rpc_gacha_recruit", {
      p_player_id: params.playerId,
      p_gold_cost: params.goldCost,
      p_picked_general_ids: [...params.pickedGeneralIds],
      p_new_pity_count: params.newPityCount,
    });

    if (error) {
      if (error.message.includes("INSUFFICIENT_GOLD")) {
        throw new Error("등용에 필요한 금화가 부족합니다.");
      }
      throw new Error(`명장 등용 처리 실패: ${error.message}`);
    }

    const payload = (data ?? {}) as {
      results?: Array<{ general_id: string; is_duplicate: boolean }>;
    };
    return (payload.results ?? []).map((r) => ({
      generalId: r.general_id,
      isDuplicate: Boolean(r.is_duplicate),
    }));
  }

  async manageAllianceAtomic(params: {
    readonly playerId: string;
    readonly action: "CREATE" | "JOIN" | "LEAVE";
    readonly name?: string;
    readonly tag?: string;
    readonly bannerColor?: string;
    readonly allianceId?: string;
  }): Promise<void> {
    const db = getGameAdminClient();
    const { error } = await db.schema("vertical_game").rpc("rpc_manage_alliance", {
      p_player_id: params.playerId,
      p_action: params.action,
      p_name: params.name ?? null,
      p_tag: params.tag ?? null,
      p_banner_color: params.bannerColor ?? "#2E8B75",
      p_alliance_id: params.allianceId ?? null,
    });
    if (error) {
      if (error.message.includes("ALREADY_IN_ALLIANCE")) throw new Error("이미 연맹에 소속되어 있습니다.");
      if (error.message.includes("uq_alliance_season_name")) throw new Error("이미 사용 중인 연맹 이름입니다.");
      throw new Error(`연맹 처리 실패: ${error.message}`);
    }
  }

  async claimQuestRewardAtomic(params: {
    readonly playerId: string;
    readonly questId: string;
    readonly reward: QuestRewardSpec;
  }): Promise<void> {
    const db = getGameAdminClient();
    const { error } = await db.schema("vertical_game").rpc("rpc_claim_quest_reward", {
      p_player_id: params.playerId,
      p_quest_id: params.questId,
      p_gold: params.reward.gold,
      p_food: params.reward.food,
      p_wood: params.reward.wood,
      p_iron: params.reward.iron,
      p_stone: params.reward.stone,
      p_troops: params.reward.troops,
    });
    if (error) {
      if (error.message.includes("QUEST_ALREADY_CLAIMED")) throw new Error("이미 수령한 패업 임무 보상입니다.");
      throw new Error(`패업 보상 수령 실패: ${error.message}`);
    }
  }

  async freeDailyGachaAtomic(params: {
    readonly playerId: string;
    readonly pickedGeneralId: string;
    readonly newPityCount: number;
  }): Promise<{ readonly generalId: string; readonly isDuplicate: boolean }> {
    const db = getGameAdminClient();
    const { data, error } = await db.schema("vertical_game").rpc("rpc_free_daily_gacha", {
      p_player_id: params.playerId,
      p_picked_general_id: params.pickedGeneralId,
      p_new_pity_count: params.newPityCount,
    });
    if (error) {
      if (error.message.includes("FREE_SUMMON_COOLDOWN")) {
        throw new Error("무료 등용 쿨다운 중입니다. 잠시 후 다시 시도하세요.");
      }
      throw new Error(`무료 명장 등용 실패: ${error.message}`);
    }
    const payload = (data ?? {}) as { general_id?: string; is_duplicate?: boolean };
    return {
      generalId: payload.general_id ?? params.pickedGeneralId,
      isDuplicate: Boolean(payload.is_duplicate),
    };
  }
}
