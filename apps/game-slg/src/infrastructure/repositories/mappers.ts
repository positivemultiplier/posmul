import type {
  AllianceEntity, BattleOutcome, BattleReportEntity, BattleRoundLog, CityDonationBountyEntity,
  CityEntity, CityStatus, EquipmentSlot, GeneralEntity, HexTileEntity, MarchActionType, MarchEntity,
  PlayerEntity, PlayerEquipmentEntity, PlayerGeneralEntity, PolicyCode, ResourceKind, SeasonConfig,
  SquadEntity, TerrainType, TileBuildingType,
} from "@/domain/entities/game-models";
import type { BuildingKey } from "@/domain/value-objects/resource-bundle";
import type { TroopType } from "@/domain/value-objects/troop-type";
import type { FormationType } from "@/domain/services/synergy-and-formation";

export interface DbSeasonRow {
  id: string;
  code: string;
  name: string;
  status: "PREPARING" | "ACTIVE" | "ENDED";
  map_size: number;
  speed_multiplier: number | string;
  hold_duration_seconds: number;
  night_shield_start_hour: number;
  night_shield_end_hour: number;
  newbie_shield_hours: number;
}

export interface DbPlayerRow {
  id: string;
  season_id: string;
  user_id: string | null;
  nickname: string;
  faction_type: "USER" | "AI";
  alliance_id: string | null;
  color_hex: string;
  home_q: number;
  home_r: number;
  food: number | string;
  wood: number | string;
  iron: number | string;
  stone: number | string;
  gold: number | string;
  hourly_food_rate: number;
  hourly_wood_rate: number;
  hourly_iron_rate: number;
  hourly_stone_rate: number;
  hourly_gold_rate: number;
  storage_cap: number;
  reserve_troops: number;
  max_reserve_troops: number;
  wounded_troops?: number | null;
  fame_max_tiles: number;
  buildings_json: Record<string, number> | null;
  gacha_pity_count?: number;
  claimed_quests?: string[] | null;
  claimed_chronicles?: string[] | null;
  last_free_summon_at?: string | null;
  policy_code?: PolicyCode | null;
  last_expedition_at?: string | null;
  tactic_points?: number | null;
  auto_recruit?: boolean;
  auto_heal?: boolean;
  last_synced_at: string;
  newbie_shield_until: string;
}

export interface DbAllianceRow {
  id: string;
  season_id: string;
  name: string;
  tag: string;
  banner_color: string;
  leader_player_id: string | null;
  total_donated_krw: number | string;
}

export interface DbHexTileRow {
  season_id: string;
  q: number;
  r: number;
  terrain: TerrainType;
  resource_type: ResourceKind | null;
  resource_level: number;
  owner_player_id: string | null;
  owner_alliance_id: string | null;
  city_id: string | null;
  garrison_power: number;
  building_type?: TileBuildingType | null;
}

export interface DbBountyRow {
  id: string;
  city_id: string;
  bounty_title: string;
  bounty_description: string;
  sponsor_name: string;
  estimated_value_krw: number;
  status: CityStatus;
  winner_label: string | null;
  prediction_game_id: string | null;
  confirmed_at: string | null;
}

export interface DbCityRow {
  id: string;
  season_id: string;
  code: string;
  name: string;
  region_name: string;
  tier: number;
  center_q: number;
  center_r: number;
  max_durability: number;
  current_durability: number;
  garrison_power: number;
  max_garrison_power: number;
  siege_opens_at: string;
  owner_player_id: string | null;
  owner_alliance_id: string | null;
  occupied_at: string | null;
  hold_confirmed_at: string | null;
  status: CityStatus;
}

export interface DbGeneralRow {
  id: string;
  code: string;
  name: string;
  faction: "WEI" | "SHU" | "WU" | "QUN";
  rarity: number;
  might: number;
  intellect: number;
  leadership: number;
  speed: number;
  aptitude_cavalry: string;
  aptitude_shield: string;
  aptitude_archer: string;
  aptitude_spear: string;
  aptitude_siege: string;
  skill_name: string;
  skill_type: "ACTIVE" | "PASSIVE" | "COMMAND";
  skill_desc: string;
  skill_rate: number | string;
  skill_power: number | string;
  portrait_url: string | null;
}

export interface DbPlayerGeneralRow {
  id: string;
  player_id: string;
  general_id: string;
  level: number;
  exp: number;
  stamina: number;
  stars: number;
  equipped_tactic_1?: string | null;
  equipped_tactic_2?: string | null;
  bonus_might?: number | null;
  bonus_intellect?: number | null;
  bonus_leadership?: number | null;
  bonus_speed?: number | null;
  weapon_code?: string | null;
  mount_code?: string | null;
  book_code?: string | null;
}

export interface DbPlayerEquipmentRow {
  id: string;
  season_id: string;
  player_id: string;
  item_code: string;
  slot: EquipmentSlot;
  rarity: number;
  equipped_pg_id: string | null;
  obtained_from: string;
}

export interface DbSquadRow {
  id: string;
  player_id: string;
  slot_index: number;
  name: string;
  troop_type: TroopType;
  formation?: FormationType;
  commander_pg_id: string | null;
  vice1_pg_id: string | null;
  vice2_pg_id: string | null;
  troops_count: number;
  max_troops: number;
  status: "IDLE" | "MARCHING" | "GARRISONED";
  current_q: number;
  current_r: number;
  auto_return?: boolean;
  auto_refill?: boolean;
}

export interface DbMarchRow {
  id: string;
  season_id: string;
  player_id: string;
  squad_id: string;
  action_type: MarchActionType;
  origin_q: number;
  origin_r: number;
  target_q: number;
  target_r: number;
  departed_at: string;
  battle_ends_at?: string | null;
  arrives_at: string;
  status: "MARCHING" | "RESOLVED" | "CANCELLED";
  battle_outcome?: BattleOutcome | null;
  rematch_count?: number;
}

export interface DbBattleReportRow {
  id: string;
  attacker_player_id: string;
  defender_player_id: string | null;
  target_q: number;
  target_r: number;
  city_id: string | null;
  outcome: BattleOutcome;
  attacker_losses: number;
  defender_losses: number;
  siege_damage: number;
  rounds_json: BattleRoundLog[] | null;
  summary: string;
  created_at: string;
}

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
    lastSyncedAt: row.last_synced_at,
    newbieShieldUntil: row.newbie_shield_until,
  };
}

export function mapAlliance(row: DbAllianceRow, memberCount: number): AllianceEntity {
  return {
    id: row.id,
    seasonId: row.season_id,
    name: row.name,
    tag: row.tag,
    bannerColor: row.banner_color,
    leaderPlayerId: row.leader_player_id,
    totalDonatedKrw: Number(row.total_donated_krw ?? 0),
    memberCount,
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
  };
}

export function mapBattleReport(row: DbBattleReportRow): BattleReportEntity {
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
    rounds: row.rounds_json ?? [],
    summary: row.summary,
    createdAt: row.created_at,
  };
}
