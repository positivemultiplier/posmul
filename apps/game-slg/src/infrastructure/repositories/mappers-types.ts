import type {
  AcademyTechKey,
  AiTier,
  AllianceTechKey,
  BattleOutcome,
  BattleRoundLog,
  CityStatus,
  DiplomacyStance,
  EquipmentSlot,
  MailItemEntity,
  MapBookmark,
  MarchActionType,
  OfficerRole,
  PolicyCode,
  ResourceKind,
  ScoutReportEntry,
  TerrainType,
  TileBuildingType,
} from "@/domain/entities/game-models";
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
  season_number?: number | null;
  accumulated_game_seconds?: number | null;
  speed_changed_at?: string | null;
  is_test_sandbox?: boolean | null;
  active_user_override?: number | null;
}

export interface DbPlayerRow {
  id: string;
  season_id: string;
  user_id: string | null;
  nickname: string;
  faction_type: "USER" | "AI";
  ai_tier?: AiTier | null;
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
  auto_abandon_lowest?: boolean;
  max_roads?: number | null;
  officers?: Partial<Record<OfficerRole, string>> | null;
  daily_tax_count?: number | null;
  last_tax_date?: string | null;
  scouted_tiles?: Record<string, ScoutReportEntry> | null;
  bookmarks?: MapBookmark[] | null;
  peace_shield_until?: string | null;
  checkin_streak?: number | null;
  last_checkin_date?: string | null;
  academy_tech?: Partial<Record<AcademyTechKey, number>> | null;
  merit_points?: number | null;
  emergency_draft_count?: number | null;
  last_draft_date?: string | null;
  mailbox?: MailItemEntity[] | null;
  lounge_faction?: "WEI" | "SHU" | "WU" | null;
  lounge_role?: "VANGUARD" | "ENGINEER" | "LOGISTICS" | "DEFENDER" | null;
  starter_general_code?: string | null;
  next_season_preregistered?: boolean | null;
  room_code?: string | null;
  last_seen_at?: string | null;
  last_synced_at: string;
  last_synced_game_seconds?: number | null;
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
  notice?: string | null;
  tech_levels?: Partial<Record<AllianceTechKey, number>> | null;
  tech_exp?: Partial<Record<AllianceTechKey, number>> | null;
  diplomacy?: Record<string, Exclude<DiplomacyStance, "NEUTRAL">> | null;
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
  is_road?: boolean | null;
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
  convoy_progress?: number | null;
  convoy_target?: number | null;
  one_tick_ready?: boolean | null;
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
  is_awakened?: boolean | null;
  tactic_level?: number | null;
}

export interface DbPlayerEquipmentRow {
  id: string;
  season_id: string;
  player_id: string;
  item_code: string;
  slot: EquipmentSlot;
  rarity: number;
  enhance_level?: number | null;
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
  commander_troops?: number | null;
  vice1_troops?: number | null;
  vice2_troops?: number | null;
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
  stamina_spent?: number | null;
  stamina_refunded?: boolean | null;
  command_type?: string | null;
  intercept_target_march_id?: string | null;
  predicted_json?: {
    readonly winChancePct?: number;
    readonly verdictLabel?: string;
    readonly expectedLossMin?: number;
    readonly expectedLossMax?: number;
    readonly attackerPower?: number;
    readonly defenderPower?: number;
  } | null;
}

export interface DbRoadProjectRow {
  id: string;
  season_id: string;
  q: number;
  r: number;
  required_points: number;
  current_points: number;
  status: "BUILDING" | "COMPLETED";
  contributors_json: Record<string, number> | null;
  completed_at: string | null;
}

export interface DbSeasonSettlementRow {
  season_id: string;
  settled_at: string;
  rankings_json: Array<{
    readonly playerId: string;
    readonly nickname: string;
    readonly role: string;
    readonly score: number;
  }> | null;
  alliance_contributions_json: Array<{
    readonly allianceId: string;
    readonly name: string;
    readonly tag: string;
    readonly totalScore: number;
    readonly totalDonatedKrw: number;
  }> | null;
  confirmed_donations_json: Array<{
    readonly cityId: string;
    readonly cityName: string;
    readonly winnerLabel: string;
    readonly bountyTitle: string;
    readonly estimatedValueKrw: number;
  }> | null;
  summary: string;
}

export interface DbPrivateRoomRow {
  code: string;
  season_id: string;
  name: string;
  host_player_id: string | null;
  created_at: string;
}

export interface DbWorldKillStreakRow {
  id: string;
  season_id: string;
  player_id: string;
  player_nickname: string;
  streak_count: number;
  is_musou: boolean;
  q: number;
  r: number;
  expires_at: string;
  created_at: string;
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
