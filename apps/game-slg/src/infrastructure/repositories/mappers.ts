import type {
  AllianceEntity,
  AllianceTechKey,
  BattleReportEntity,
  BattleRoundLog,
  BattleTelemetry,
  CityDonationBountyEntity,
  CityEntity,
  GeneralEntity,
  HexTileEntity,
  MarchEntity,
  PlayerEntity,
  PlayerEquipmentEntity,
  PlayerGeneralEntity,
  PrivateRoomEntity,
  SeasonConfig,
  SeasonSettlementEntity,
  SharedRoadProjectEntity,
  SquadEntity,
  WorldKillStreakEntity,
} from "@/domain/entities/game-models";
import type { BuildingKey } from "@/domain/value-objects/resource-bundle";
import type {
  DbAllianceRow,
  DbBattleReportRow,
  DbBountyRow,
  DbCityRow,
  DbGeneralRow,
  DbHexTileRow,
  DbMarchRow,
  DbPlayerEquipmentRow,
  DbPlayerGeneralRow,
  DbPlayerRow,
  DbPrivateRoomRow,
  DbRoadProjectRow,
  DbSeasonRow,
  DbSeasonSettlementRow,
  DbSquadRow,
  DbWorldKillStreakRow,
} from "./mappers-types";

export type {
  DbAllianceRow,
  DbBattleReportRow,
  DbBountyRow,
  DbCityRow,
  DbGeneralRow,
  DbHexTileRow,
  DbMarchRow,
  DbPlayerEquipmentRow,
  DbPlayerGeneralRow,
  DbPlayerRow,
  DbPrivateRoomRow,
  DbRoadProjectRow,
  DbSeasonRow,
  DbSeasonSettlementRow,
  DbSquadRow,
  DbWorldKillStreakRow,
} from "./mappers-types";

export function mapSeason(row: DbSeasonRow): SeasonConfig {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    status: row.status,
    mapSize: row.map_size,
    speedMultiplier: Number(row.speed_multiplier),
    holdDurationSeconds: row.hold_duration_seconds,
    nightShieldStartHour: row.night_shield_start_hour,
    nightShieldEndHour: row.night_shield_end_hour,
    newbieShieldHours: row.newbie_shield_hours,
    seasonNumber: Number(row.season_number ?? 1),
    accumulatedGameSeconds: Number(row.accumulated_game_seconds ?? 0),
    speedChangedAt: row.speed_changed_at ?? undefined,
    isTestSandbox: row.is_test_sandbox ?? true,
    activeUserOverride: row.active_user_override ?? null,
  };
}

export function mapPlayer(row: DbPlayerRow): PlayerEntity {
  const b = row.buildings_json ?? {};
  const buildings: Record<BuildingKey, number> = {
    hall: Number(b.hall ?? 1),
    farm: Number(b.farm ?? 1),
    lumber: Number(b.lumber ?? 1),
    iron_mine: Number(b.iron_mine ?? 1),
    quarry: Number(b.quarry ?? 1),
    warehouse: Number(b.warehouse ?? 1),
    barracks: Number(b.barracks ?? 1),
    wall: Number(b.wall ?? 1),
  };

  return {
    id: row.id,
    seasonId: row.season_id,
    userId: row.user_id,
    nickname: row.nickname,
    factionType: row.faction_type,
    aiTier: row.ai_tier ?? null,
    allianceId: row.alliance_id,
    colorHex: row.color_hex,
    homeQ: row.home_q,
    homeR: row.home_r,
    resources: {
      food: Number(row.food),
      wood: Number(row.wood),
      iron: Number(row.iron),
      stone: Number(row.stone),
      gold: Number(row.gold),
    },
    hourlyRates: {
      food: row.hourly_food_rate,
      wood: row.hourly_wood_rate,
      iron: row.hourly_iron_rate,
      stone: row.hourly_stone_rate,
      gold: row.hourly_gold_rate,
    },
    storageCap: row.storage_cap,
    reserveTroops: row.reserve_troops,
    maxReserveTroops: row.max_reserve_troops,
    woundedTroops: Number(row.wounded_troops ?? 0),
    fameMaxTiles: row.fame_max_tiles,
    buildings,
    gachaPityCount: Number(row.gacha_pity_count ?? 0),
    claimedQuests: Array.isArray(row.claimed_quests) ? row.claimed_quests : [],
    claimedChronicles: Array.isArray(row.claimed_chronicles) ? row.claimed_chronicles : [],
    lastFreeSummonAt: row.last_free_summon_at ?? null,
    policyCode: row.policy_code ?? "FARM_ARMY",
    lastExpeditionAt: row.last_expedition_at ?? null,
    tacticPoints: Number(row.tactic_points ?? 600),
    autoRecruit: Boolean(row.auto_recruit ?? false),
    autoHeal: Boolean(row.auto_heal ?? false),
    autoAbandonLowest: row.auto_abandon_lowest ?? true,
    maxRoads: Number(row.max_roads ?? 16),
    officers: row.officers && typeof row.officers === "object" ? row.officers : {},
    dailyTaxCount: Number(row.daily_tax_count ?? 0),
    lastTaxDate: row.last_tax_date ?? null,
    scoutedTiles: row.scouted_tiles && typeof row.scouted_tiles === "object" ? row.scouted_tiles : {},
    bookmarks: Array.isArray(row.bookmarks) ? row.bookmarks : [],
    peaceShieldUntil: row.peace_shield_until ?? null,
    checkinStreak: Number(row.checkin_streak ?? 0),
    lastCheckinDate: row.last_checkin_date ?? null,
    academyTech: {
      farming: Number(row.academy_tech?.farming ?? 0),
      warehouse: Number(row.academy_tech?.warehouse ?? 0),
      command: Number(row.academy_tech?.command ?? 0),
      offense: Number(row.academy_tech?.offense ?? 0),
      defense: Number(row.academy_tech?.defense ?? 0),
      medicine: Number(row.academy_tech?.medicine ?? 0),
    },
    meritPoints: Number(row.merit_points ?? 0),
    emergencyDraftCount: Number(row.emergency_draft_count ?? 0),
    lastDraftDate: row.last_draft_date ?? null,
    mailbox: Array.isArray(row.mailbox) ? row.mailbox : [],
    loungeFaction: row.lounge_faction ?? null,
    loungeRole: row.lounge_role ?? null,
    starterGeneralCode: row.starter_general_code ?? null,
    nextSeasonPreregistered: Boolean(row.next_season_preregistered ?? false),
    roomCode: row.room_code ?? null,
    lastSeenAt: row.last_seen_at ?? row.last_synced_at,
    lastSyncedAt: row.last_synced_at,
    lastSyncedGameSeconds: Number(row.last_synced_game_seconds ?? 0),
    newbieShieldUntil: row.newbie_shield_until,
    innerLand:
      b && typeof (b as Record<string, unknown>).inner_land === "object" && (b as Record<string, unknown>).inner_land !== null
        ? ((b as Record<string, unknown>).inner_land as PlayerEntity["innerLand"])
        : null,
    bingfaByPg:
      b && typeof (b as Record<string, unknown>).bingfa_by_pg === "object" && (b as Record<string, unknown>).bingfa_by_pg !== null
        ? ((b as Record<string, unknown>).bingfa_by_pg as PlayerEntity["bingfaByPg"])
        : null,
    siegeDelegation:
      b && typeof (b as Record<string, unknown>).siege_delegation === "object" && (b as Record<string, unknown>).siege_delegation !== null
        ? ((b as Record<string, unknown>).siege_delegation as PlayerEntity["siegeDelegation"])
        : null,
    fiefRelocation:
      b && typeof (b as Record<string, unknown>).fief_relocation === "object" && (b as Record<string, unknown>).fief_relocation !== null
        ? ((b as Record<string, unknown>).fief_relocation as PlayerEntity["fiefRelocation"])
        : null,
    banditSubjugation:
      b && typeof (b as Record<string, unknown>).bandit_subjugation === "object" && (b as Record<string, unknown>).bandit_subjugation !== null
        ? ((b as Record<string, unknown>).bandit_subjugation as PlayerEntity["banditSubjugation"])
        : null,
    professionServerState:
      b && typeof (b as Record<string, unknown>).profession_state === "object" && (b as Record<string, unknown>).profession_state !== null
        ? ((b as Record<string, unknown>).profession_state as PlayerEntity["professionServerState"])
        : null,
    allianceBenefits:
      b && typeof (b as Record<string, unknown>).alliance_benefits === "object" && (b as Record<string, unknown>).alliance_benefits !== null
        ? ((b as Record<string, unknown>).alliance_benefits as PlayerEntity["allianceBenefits"])
        : null,
    relocationState:
      b && typeof (b as Record<string, unknown>).relocation_state === "object" && (b as Record<string, unknown>).relocation_state !== null
        ? ({
            ...((b as Record<string, unknown>).relocation_state as NonNullable<PlayerEntity["relocationState"]>),
            homeCoord: { q: row.home_q, r: row.home_r },
          } as PlayerEntity["relocationState"])
        : null,
    professionId:
      b && typeof (b as Record<string, unknown>).profession_id === "string"
        ? ((b as Record<string, unknown>).profession_id as string)
        : null,
    personalStratagems:
      b && typeof (b as Record<string, unknown>).personal_stratagems === "object" && (b as Record<string, unknown>).personal_stratagems !== null
        ? ((b as Record<string, unknown>).personal_stratagems as PlayerEntity["personalStratagems"])
        : null,
    allianceStratagems:
      b && typeof (b as Record<string, unknown>).alliance_stratagems === "object" && (b as Record<string, unknown>).alliance_stratagems !== null
        ? ((b as Record<string, unknown>).alliance_stratagems as PlayerEntity["allianceStratagems"])
        : null,
    allianceCityBuildings:
      b && typeof (b as Record<string, unknown>).alliance_city_buildings === "object" && (b as Record<string, unknown>).alliance_city_buildings !== null
        ? ((b as Record<string, unknown>).alliance_city_buildings as PlayerEntity["allianceCityBuildings"])
        : null,
    allianceLoops:
      b && typeof (b as Record<string, unknown>).alliance_loops === "object" && (b as Record<string, unknown>).alliance_loops !== null
        ? ((b as Record<string, unknown>).alliance_loops as PlayerEntity["allianceLoops"])
        : null,
    forgeAndStable:
      b && typeof (b as Record<string, unknown>).forge_and_stable === "object" && (b as Record<string, unknown>).forge_and_stable !== null
        ? ((b as Record<string, unknown>).forge_and_stable as PlayerEntity["forgeAndStable"])
        : null,
    liveCastleUpgrade:
      b && typeof (b as Record<string, unknown>).live_castle_upgrade === "object" && (b as Record<string, unknown>).live_castle_upgrade !== null
        ? ((b as Record<string, unknown>).live_castle_upgrade as PlayerEntity["liveCastleUpgrade"])
        : null,
    siegeCamps:
      b && typeof (b as Record<string, unknown>).siege_camps === "object" && (b as Record<string, unknown>).siege_camps !== null
        ? ((b as Record<string, unknown>).siege_camps as PlayerEntity["siegeCamps"])
        : null,
    yanwuAndMeritShop:
      b && typeof (b as Record<string, unknown>).yanwu_and_merit_shop === "object" && (b as Record<string, unknown>).yanwu_and_merit_shop !== null
        ? ((b as Record<string, unknown>).yanwu_and_merit_shop as PlayerEntity["yanwuAndMeritShop"])
        : null,
    drillStrategyRomance:
      b && typeof (b as Record<string, unknown>).drill_strategy_romance === "object" && (b as Record<string, unknown>).drill_strategy_romance !== null
        ? ((b as Record<string, unknown>).drill_strategy_romance as PlayerEntity["drillStrategyRomance"])
        : null,
    advancedTroopsBySquad:
      b && typeof (b as Record<string, unknown>).advanced_troops_by_squad === "object" && (b as Record<string, unknown>).advanced_troops_by_squad !== null
        ? ((b as Record<string, unknown>).advanced_troops_by_squad as PlayerEntity["advancedTroopsBySquad"])
        : null,
    hegemonyPacks:
      b && typeof (b as Record<string, unknown>).hegemony_packs === "object" && (b as Record<string, unknown>).hegemony_packs !== null
        ? ((b as Record<string, unknown>).hegemony_packs as PlayerEntity["hegemonyPacks"])
        : null,
    cityPredictions:
      b && typeof (b as Record<string, unknown>).city_predictions === "object" && (b as Record<string, unknown>).city_predictions !== null
        ? ((b as Record<string, unknown>).city_predictions as PlayerEntity["cityPredictions"])
        : null,
    generalStatAllocByPg:
      b && typeof (b as Record<string, unknown>).general_stat_alloc_by_pg === "object" && (b as Record<string, unknown>).general_stat_alloc_by_pg !== null
        ? ((b as Record<string, unknown>).general_stat_alloc_by_pg as PlayerEntity["generalStatAllocByPg"])
        : null,
    scheduledTileSieges:
      b && typeof (b as Record<string, unknown>).scheduled_tile_sieges === "object" && (b as Record<string, unknown>).scheduled_tile_sieges !== null
        ? ((b as Record<string, unknown>).scheduled_tile_sieges as PlayerEntity["scheduledTileSieges"])
        : null,
    gachaRecruitSettings:
      b && typeof (b as Record<string, unknown>).gacha_recruit_settings === "object" && (b as Record<string, unknown>).gacha_recruit_settings !== null
        ? ((b as Record<string, unknown>).gacha_recruit_settings as PlayerEntity["gachaRecruitSettings"])
        : null,
    luoyangSiegeOps:
      b && typeof (b as Record<string, unknown>).luoyang_siege_ops === "object" && (b as Record<string, unknown>).luoyang_siege_ops !== null
        ? ((b as Record<string, unknown>).luoyang_siege_ops as PlayerEntity["luoyangSiegeOps"])
        : null,
    s1CityFirstCaptureClaimed:
      b && Array.isArray((b as Record<string, unknown>).s1_city_first_capture_claimed)
        ? ((b as Record<string, unknown>).s1_city_first_capture_claimed as ReadonlyArray<string>)
        : null,
    cosmeticsLoadout:
      b && typeof (b as Record<string, unknown>).cosmetics_loadout === "object" && (b as Record<string, unknown>).cosmetics_loadout !== null
        ? ((b as Record<string, unknown>).cosmetics_loadout as PlayerEntity["cosmeticsLoadout"])
        : null,
    threeLaneOps:
      b && typeof (b as Record<string, unknown>).three_lane_ops === "object" && (b as Record<string, unknown>).three_lane_ops !== null
        ? ((b as Record<string, unknown>).three_lane_ops as PlayerEntity["threeLaneOps"])
        : null,
    season3DayOps:
      b && typeof (b as Record<string, unknown>).season_3day_ops === "object" && (b as Record<string, unknown>).season_3day_ops !== null
        ? ((b as Record<string, unknown>).season_3day_ops as PlayerEntity["season3DayOps"])
        : null,
    dailyArenaState:
      b && typeof (b as Record<string, unknown>).daily_arena_state === "object" && (b as Record<string, unknown>).daily_arena_state !== null
        ? ((b as Record<string, unknown>).daily_arena_state as PlayerEntity["dailyArenaState"])
        : null,
    serverHeatClaimedTiers:
      b && Array.isArray((b as Record<string, unknown>).server_heat_claimed_tiers)
        ? ((b as Record<string, unknown>).server_heat_claimed_tiers as ReadonlyArray<number>)
        : null,
    scenarioStratagems:
      b && typeof (b as Record<string, unknown>).scenario_stratagems === "object" && (b as Record<string, unknown>).scenario_stratagems !== null
        ? ((b as Record<string, unknown>).scenario_stratagems as PlayerEntity["scenarioStratagems"])
        : null,
    cityBurnAndStructures:
      b && typeof (b as Record<string, unknown>).city_burn_and_structures === "object" && (b as Record<string, unknown>).city_burn_and_structures !== null
        ? ((b as Record<string, unknown>).city_burn_and_structures as PlayerEntity["cityBurnAndStructures"])
        : null,
    romanceTactics:
      b && typeof (b as Record<string, unknown>).romance_tactics === "object" && (b as Record<string, unknown>).romance_tactics !== null
        ? ((b as Record<string, unknown>).romance_tactics as PlayerEntity["romanceTactics"])
        : null,
    seasonSettlement:
      b && typeof (b as Record<string, unknown>).season_settlement === "object" && (b as Record<string, unknown>).season_settlement !== null
        ? ((b as Record<string, unknown>).season_settlement as PlayerEntity["seasonSettlement"])
        : null,
    pvpRestFatigue:
      b && typeof (b as Record<string, unknown>).pvp_rest_fatigue === "object" && (b as Record<string, unknown>).pvp_rest_fatigue !== null
        ? ((b as Record<string, unknown>).pvp_rest_fatigue as PlayerEntity["pvpRestFatigue"])
        : null,
    dailyFoodShop:
      b && typeof (b as Record<string, unknown>).daily_food_shop === "object" && (b as Record<string, unknown>).daily_food_shop !== null
        ? ((b as Record<string, unknown>).daily_food_shop as PlayerEntity["dailyFoodShop"])
        : null,
    allianceGovernance:
      b && typeof (b as Record<string, unknown>).alliance_governance === "object" && (b as Record<string, unknown>).alliance_governance !== null
        ? ((b as Record<string, unknown>).alliance_governance as PlayerEntity["allianceGovernance"])
        : null,
    s1CoreSystems:
      b && typeof (b as Record<string, unknown>).s1_core_systems === "object" && (b as Record<string, unknown>).s1_core_systems !== null
        ? ((b as Record<string, unknown>).s1_core_systems as PlayerEntity["s1CoreSystems"])
        : null,
    s1Finishing:
      b && typeof (b as Record<string, unknown>).s1_finishing === "object" && (b as Record<string, unknown>).s1_finishing !== null
        ? ((b as Record<string, unknown>).s1_finishing as PlayerEntity["s1Finishing"])
        : null,
    basicGuide100:
      b && typeof (b as Record<string, unknown>).basic_guide_100 === "object" && (b as Record<string, unknown>).basic_guide_100 !== null
        ? ((b as Record<string, unknown>).basic_guide_100 as PlayerEntity["basicGuide100"])
        : null,
  };
}

export function mapAlliance(row: DbAllianceRow, memberCount: number): AllianceEntity {
  const tl = row.tech_levels ?? {};
  const te = row.tech_exp ?? {};
  const techLevels: Record<AllianceTechKey, number> = {
    production: Number(tl.production ?? 0),
    march_speed: Number(tl.march_speed ?? 0),
    siege: Number(tl.siege ?? 0),
    territory: Number(tl.territory ?? 0),
  };
  const techExp: Record<AllianceTechKey, number> = {
    production: Number(te.production ?? 0),
    march_speed: Number(te.march_speed ?? 0),
    siege: Number(te.siege ?? 0),
    territory: Number(te.territory ?? 0),
  };

  return {
    id: row.id,
    seasonId: row.season_id,
    name: row.name,
    tag: row.tag,
    bannerColor: row.banner_color,
    leaderPlayerId: row.leader_player_id,
    totalDonatedKrw: Number(row.total_donated_krw ?? 0),
    memberCount,
    notice: row.notice ?? "",
    techLevels,
    techExp,
    diplomacy: row.diplomacy && typeof row.diplomacy === "object" ? row.diplomacy : {},
  };
}

export function mapTile(row: DbHexTileRow): HexTileEntity {
  return {
    seasonId: row.season_id,
    q: row.q,
    r: row.r,
    terrain: row.terrain,
    resourceType: row.resource_type,
    resourceLevel: row.resource_level,
    ownerPlayerId: row.owner_player_id,
    ownerAllianceId: row.owner_alliance_id,
    cityId: row.city_id,
    garrisonPower: row.garrison_power,
    buildingType: row.building_type ?? "NONE",
    isRoad: Boolean(row.is_road ?? false),
  };
}

export function mapBounty(row: DbBountyRow): CityDonationBountyEntity {
  return {
    id: row.id,
    cityId: row.city_id,
    bountyTitle: row.bounty_title,
    bountyDescription: row.bounty_description,
    sponsorName: row.sponsor_name,
    estimatedValueKrw: row.estimated_value_krw,
    status: row.status,
    winnerLabel: row.winner_label,
    predictionGameId: row.prediction_game_id,
    confirmedAt: row.confirmed_at,
  };
}

export function mapCity(row: DbCityRow, bounty?: CityDonationBountyEntity | null): CityEntity {
  return {
    id: row.id,
    seasonId: row.season_id,
    code: row.code,
    name: row.name,
    regionName: row.region_name,
    tier: row.tier,
    centerQ: row.center_q,
    centerR: row.center_r,
    maxDurability: row.max_durability,
    currentDurability: row.current_durability,
    garrisonPower: row.garrison_power,
    maxGarrisonPower: row.max_garrison_power,
    siegeOpensAt: row.siege_opens_at,
    ownerPlayerId: row.owner_player_id,
    ownerAllianceId: row.owner_alliance_id,
    occupiedAt: row.occupied_at,
    holdConfirmedAt: row.hold_confirmed_at,
    status: row.status,
    convoyProgress: Number(row.convoy_progress ?? 0),
    convoyTarget: Number(row.convoy_target ?? 100),
    oneTickReady: Boolean(row.one_tick_ready ?? false),
    bounty: bounty ?? null,
  };
}

export function mapGeneral(row: DbGeneralRow): GeneralEntity {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    faction: row.faction,
    rarity: row.rarity,
    might: row.might,
    intellect: row.intellect,
    leadership: row.leadership,
    speed: row.speed,
    aptitudes: {
      CAVALRY: row.aptitude_cavalry,
      SHIELD: row.aptitude_shield,
      ARCHER: row.aptitude_archer,
      SPEAR: row.aptitude_spear,
      SIEGE: row.aptitude_siege,
    },
    skillName: row.skill_name,
    skillType: row.skill_type,
    skillDesc: row.skill_desc,
    skillRate: Number(row.skill_rate),
    skillPower: Number(row.skill_power),
    portraitUrl: row.portrait_url,
  };
}

export function mapPlayerGeneral(
  row: DbPlayerGeneralRow,
  general: GeneralEntity
): PlayerGeneralEntity {
  return {
    id: row.id,
    playerId: row.player_id,
    generalId: row.general_id,
    level: row.level,
    exp: row.exp,
    stamina: row.stamina,
    stars: row.stars,
    equippedTactic1: row.equipped_tactic_1 ?? null,
    equippedTactic2: row.equipped_tactic_2 ?? null,
    bonusMight: Number(row.bonus_might ?? 0),
    bonusIntellect: Number(row.bonus_intellect ?? 0),
    bonusLeadership: Number(row.bonus_leadership ?? 0),
    bonusSpeed: Number(row.bonus_speed ?? 0),
    weaponCode: row.weapon_code ?? null,
    mountCode: row.mount_code ?? null,
    bookCode: row.book_code ?? null,
    isAwakened: Boolean(row.is_awakened ?? false),
    tacticLevel: Number(row.tactic_level ?? 1),
    general,
  };
}

export function mapPlayerEquipment(row: DbPlayerEquipmentRow): PlayerEquipmentEntity {
  return {
    id: row.id,
    seasonId: row.season_id,
    playerId: row.player_id,
    itemCode: row.item_code,
    slot: row.slot,
    rarity: row.rarity,
    enhanceLevel: Number(row.enhance_level ?? 0),
    equippedPgId: row.equipped_pg_id,
    obtainedFrom: row.obtained_from,
  };
}

export function mapSquad(row: DbSquadRow): SquadEntity {
  return {
    id: row.id,
    playerId: row.player_id,
    slotIndex: row.slot_index,
    name: row.name,
    troopType: row.troop_type,
    formation: row.formation ?? "BALANCED",
    commanderPgId: row.commander_pg_id,
    vice1PgId: row.vice1_pg_id,
    vice2PgId: row.vice2_pg_id,
    troopsCount: row.troops_count,
    commanderTroops: row.commander_troops != null ? Number(row.commander_troops) : undefined,
    vice1Troops: row.vice1_troops != null ? Number(row.vice1_troops) : undefined,
    vice2Troops: row.vice2_troops != null ? Number(row.vice2_troops) : undefined,
    maxTroops: row.max_troops,
    status: row.status,
    currentQ: row.current_q,
    currentR: row.current_r,
    autoReturn: row.auto_return ?? true,
    autoRefill: row.auto_refill ?? true,
  };
}

export function mapMarch(row: DbMarchRow): MarchEntity {
  return {
    id: row.id,
    seasonId: row.season_id,
    playerId: row.player_id,
    squadId: row.squad_id,
    actionType: row.action_type,
    originQ: row.origin_q,
    originR: row.origin_r,
    targetQ: row.target_q,
    targetR: row.target_r,
    departedAt: row.departed_at,
    battleEndsAt: row.battle_ends_at ?? null,
    arrivesAt: row.arrives_at,
    status: row.status,
    battleOutcome: row.battle_outcome ?? null,
    rematchCount: Number(row.rematch_count ?? 0),
    staminaSpent: row.stamina_spent != null ? Number(row.stamina_spent) : undefined,
    staminaRefunded: Boolean(row.stamina_refunded ?? false),
    commandType: row.command_type ?? undefined,
    interceptTargetMarchId: row.intercept_target_march_id ?? null,
    predictedJson: row.predicted_json ?? null,
  };
}

export function mapRoadProject(row: DbRoadProjectRow): SharedRoadProjectEntity {
  return {
    id: row.id,
    seasonId: row.season_id,
    q: row.q,
    r: row.r,
    requiredPoints: Number(row.required_points ?? 100),
    currentPoints: Number(row.current_points ?? 0),
    status: row.status,
    contributors: row.contributors_json ?? {},
    completedAt: row.completed_at,
  };
}

export function mapSeasonSettlement(row: DbSeasonSettlementRow): SeasonSettlementEntity {
  return {
    seasonId: row.season_id,
    settledAt: row.settled_at,
    rankings: Array.isArray(row.rankings_json) ? row.rankings_json : [],
    allianceContributions: Array.isArray(row.alliance_contributions_json)
      ? row.alliance_contributions_json
      : [],
    confirmedDonations: Array.isArray(row.confirmed_donations_json)
      ? row.confirmed_donations_json
      : [],
    summary: row.summary ?? "",
  };
}

export function mapPrivateRoom(row: DbPrivateRoomRow): PrivateRoomEntity {
  return {
    code: row.code,
    seasonId: row.season_id,
    name: row.name,
    hostPlayerId: row.host_player_id,
    createdAt: row.created_at,
  };
}

export function mapWorldKillStreak(row: DbWorldKillStreakRow): WorldKillStreakEntity {
  return {
    id: row.id,
    seasonId: row.season_id,
    playerId: row.player_id,
    playerNickname: row.player_nickname,
    streakCount: Number(row.streak_count ?? 3),
    isMusou: Boolean(row.is_musou),
    q: Number(row.q),
    r: Number(row.r),
    expiresAt: row.expires_at,
    createdAt: row.created_at,
  };
}

export function mapBattleReport(row: DbBattleReportRow): BattleReportEntity {
  const raw = row.rounds_json as
    | BattleRoundLog[]
    | { readonly rounds?: BattleRoundLog[]; readonly telemetry?: BattleTelemetry | null }
    | null;
  const rounds = Array.isArray(raw) ? raw : (raw?.rounds ?? []);
  const telemetry = Array.isArray(raw) ? null : (raw?.telemetry ?? null);

  return {
    id: row.id,
    attackerPlayerId: row.attacker_player_id,
    defenderPlayerId: row.defender_player_id,
    targetQ: row.target_q,
    targetR: row.target_r,
    cityId: row.city_id,
    outcome: row.outcome,
    attackerLosses: row.attacker_losses,
    defenderLosses: row.defender_losses,
    siegeDamage: row.siege_damage,
    rounds,
    telemetry,
    summary: row.summary,
    createdAt: row.created_at,
  };
}
