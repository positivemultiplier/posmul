-- ==============================================================================
-- Schema: vertical_game (PosMul 게임 수직 확장 버티컬 - game.posmul.com 삼국지 육각 SLG)
-- ==============================================================================

CREATE SCHEMA IF NOT EXISTS vertical_game;

GRANT USAGE ON SCHEMA vertical_game TO anon, authenticated, service_role;

CREATE TABLE IF NOT EXISTS vertical_game.seasons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'ACTIVE',
    map_size INT NOT NULL DEFAULT 40,
    speed_multiplier NUMERIC(6, 2) NOT NULL DEFAULT 10.0,
    hold_duration_seconds INT NOT NULL DEFAULT 900,
    night_shield_start_hour INT NOT NULL DEFAULT 0,
    night_shield_end_hour INT NOT NULL DEFAULT 8,
    newbie_shield_hours INT NOT NULL DEFAULT 48,
    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    ends_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_season_status CHECK (status IN ('PREPARING', 'ACTIVE', 'ENDED'))
);

CREATE TABLE IF NOT EXISTS vertical_game.alliances (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    season_id UUID NOT NULL REFERENCES vertical_game.seasons(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    tag TEXT NOT NULL,
    banner_color TEXT NOT NULL DEFAULT '#2E8B75',
    leader_player_id UUID,
    total_donated_krw BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_alliance_season_name UNIQUE (season_id, name)
);

CREATE TABLE IF NOT EXISTS vertical_game.players (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    season_id UUID NOT NULL REFERENCES vertical_game.seasons(id) ON DELETE CASCADE,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    nickname TEXT NOT NULL,
    faction_type TEXT NOT NULL DEFAULT 'USER',
    alliance_id UUID REFERENCES vertical_game.alliances(id) ON DELETE SET NULL,
    color_hex TEXT NOT NULL DEFAULT '#2E8B75',
    home_q INT NOT NULL,
    home_r INT NOT NULL,
    food NUMERIC(14, 2) NOT NULL DEFAULT 5000,
    wood NUMERIC(14, 2) NOT NULL DEFAULT 5000,
    iron NUMERIC(14, 2) NOT NULL DEFAULT 4000,
    stone NUMERIC(14, 2) NOT NULL DEFAULT 4000,
    gold NUMERIC(14, 2) NOT NULL DEFAULT 1500,
    hourly_food_rate INT NOT NULL DEFAULT 600,
    hourly_wood_rate INT NOT NULL DEFAULT 600,
    hourly_iron_rate INT NOT NULL DEFAULT 450,
    hourly_stone_rate INT NOT NULL DEFAULT 450,
    hourly_gold_rate INT NOT NULL DEFAULT 200,
    storage_cap INT NOT NULL DEFAULT 30000,
    reserve_troops INT NOT NULL DEFAULT 3000,
    max_reserve_troops INT NOT NULL DEFAULT 6000,
    fame_max_tiles INT NOT NULL DEFAULT 25,
    buildings_json JSONB NOT NULL DEFAULT '{
        "hall": 1,
        "farm": 1,
        "lumber": 1,
        "iron_mine": 1,
        "quarry": 1,
        "warehouse": 1,
        "barracks": 1,
        "wall": 1
    }'::jsonb,
    last_synced_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    newbie_shield_until TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '48 hours'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_player_faction CHECK (faction_type IN ('USER', 'AI')),
    CONSTRAINT uq_season_user UNIQUE (season_id, user_id)
);

CREATE TABLE IF NOT EXISTS vertical_game.alliance_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    alliance_id UUID NOT NULL REFERENCES vertical_game.alliances(id) ON DELETE CASCADE,
    player_id UUID NOT NULL REFERENCES vertical_game.players(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'MEMBER',
    joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_member_role CHECK (role IN ('LEADER', 'OFFICER', 'MEMBER')),
    CONSTRAINT uq_alliance_member UNIQUE (alliance_id, player_id)
);

CREATE TABLE IF NOT EXISTS vertical_game.cities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    season_id UUID NOT NULL REFERENCES vertical_game.seasons(id) ON DELETE CASCADE,
    code TEXT NOT NULL,
    name TEXT NOT NULL,
    region_name TEXT NOT NULL,
    tier INT NOT NULL DEFAULT 1,
    center_q INT NOT NULL,
    center_r INT NOT NULL,
    max_durability INT NOT NULL DEFAULT 1000,
    current_durability INT NOT NULL DEFAULT 1000,
    garrison_power INT NOT NULL DEFAULT 1200,
    max_garrison_power INT NOT NULL DEFAULT 1200,
    siege_opens_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    owner_player_id UUID REFERENCES vertical_game.players(id) ON DELETE SET NULL,
    owner_alliance_id UUID REFERENCES vertical_game.alliances(id) ON DELETE SET NULL,
    occupied_at TIMESTAMPTZ,
    hold_confirmed_at TIMESTAMPTZ,
    status TEXT NOT NULL DEFAULT 'OPEN',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_city_status CHECK (status IN ('LOCKED', 'OPEN', 'HOLDING', 'DONATED')),
    CONSTRAINT uq_city_season_code UNIQUE (season_id, code)
);

CREATE TABLE IF NOT EXISTS vertical_game.city_donation_bounties (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    season_id UUID NOT NULL REFERENCES vertical_game.seasons(id) ON DELETE CASCADE,
    city_id UUID NOT NULL REFERENCES vertical_game.cities(id) ON DELETE CASCADE UNIQUE,
    bounty_title TEXT NOT NULL,
    bounty_description TEXT NOT NULL,
    sponsor_name TEXT NOT NULL DEFAULT 'PosMul 테스트 기부 풀',
    estimated_value_krw INT NOT NULL DEFAULT 100000,
    direct_donation_item_id UUID,
    institute_id UUID,
    prediction_game_id UUID,
    status TEXT NOT NULL DEFAULT 'OPEN',
    winner_label TEXT,
    winner_alliance_id UUID REFERENCES vertical_game.alliances(id) ON DELETE SET NULL,
    mvp_player_id UUID REFERENCES vertical_game.players(id) ON DELETE SET NULL,
    confirmed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_bounty_status CHECK (status IN ('LOCKED', 'OPEN', 'HOLDING', 'DONATED'))
);

CREATE TABLE IF NOT EXISTS vertical_game.hex_tiles (
    season_id UUID NOT NULL REFERENCES vertical_game.seasons(id) ON DELETE CASCADE,
    q INT NOT NULL,
    r INT NOT NULL,
    terrain TEXT NOT NULL DEFAULT 'PLAIN',
    resource_type TEXT,
    resource_level INT NOT NULL DEFAULT 1,
    owner_player_id UUID REFERENCES vertical_game.players(id) ON DELETE SET NULL,
    owner_alliance_id UUID REFERENCES vertical_game.alliances(id) ON DELETE SET NULL,
    city_id UUID REFERENCES vertical_game.cities(id) ON DELETE SET NULL,
    garrison_power INT NOT NULL DEFAULT 150,
    captured_at TIMESTAMPTZ,
    PRIMARY KEY (season_id, q, r),
    CONSTRAINT chk_tile_terrain CHECK (terrain IN ('PLAIN', 'FARM', 'FOREST', 'IRON', 'QUARRY', 'MOUNTAIN', 'RIVER', 'CITY', 'PASS'))
);

CREATE TABLE IF NOT EXISTS vertical_game.generals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    faction TEXT NOT NULL,
    rarity INT NOT NULL DEFAULT 4,
    might INT NOT NULL,
    intellect INT NOT NULL,
    leadership INT NOT NULL,
    speed INT NOT NULL,
    aptitude_cavalry TEXT NOT NULL DEFAULT 'B',
    aptitude_shield TEXT NOT NULL DEFAULT 'B',
    aptitude_archer TEXT NOT NULL DEFAULT 'B',
    aptitude_spear TEXT NOT NULL DEFAULT 'B',
    aptitude_siege TEXT NOT NULL DEFAULT 'B',
    skill_name TEXT NOT NULL,
    skill_type TEXT NOT NULL DEFAULT 'ACTIVE',
    skill_desc TEXT NOT NULL,
    skill_rate NUMERIC(4, 2) NOT NULL DEFAULT 0.40,
    skill_power NUMERIC(5, 2) NOT NULL DEFAULT 1.45,
    portrait_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_general_faction CHECK (faction IN ('WEI', 'SHU', 'WU', 'QUN')),
    CONSTRAINT chk_general_rarity CHECK (rarity BETWEEN 3 AND 5)
);

CREATE TABLE IF NOT EXISTS vertical_game.player_generals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    season_id UUID NOT NULL REFERENCES vertical_game.seasons(id) ON DELETE CASCADE,
    player_id UUID NOT NULL REFERENCES vertical_game.players(id) ON DELETE CASCADE,
    general_id UUID NOT NULL REFERENCES vertical_game.generals(id) ON DELETE CASCADE,
    level INT NOT NULL DEFAULT 1,
    exp INT NOT NULL DEFAULT 0,
    stamina INT NOT NULL DEFAULT 120,
    stamina_synced_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    stars INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_player_general UNIQUE (season_id, player_id, general_id)
);

CREATE TABLE IF NOT EXISTS vertical_game.squads (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    season_id UUID NOT NULL REFERENCES vertical_game.seasons(id) ON DELETE CASCADE,
    player_id UUID NOT NULL REFERENCES vertical_game.players(id) ON DELETE CASCADE,
    slot_index INT NOT NULL,
    name TEXT NOT NULL DEFAULT '제1군',
    troop_type TEXT NOT NULL DEFAULT 'SPEAR',
    commander_pg_id UUID REFERENCES vertical_game.player_generals(id) ON DELETE SET NULL,
    vice1_pg_id UUID REFERENCES vertical_game.player_generals(id) ON DELETE SET NULL,
    vice2_pg_id UUID REFERENCES vertical_game.player_generals(id) ON DELETE SET NULL,
    troops_count INT NOT NULL DEFAULT 0,
    max_troops INT NOT NULL DEFAULT 3000,
    status TEXT NOT NULL DEFAULT 'IDLE',
    current_q INT NOT NULL,
    current_r INT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_squad_slot CHECK (slot_index BETWEEN 1 AND 3),
    CONSTRAINT chk_squad_troop CHECK (troop_type IN ('CAVALRY', 'SHIELD', 'ARCHER', 'SPEAR', 'SIEGE')),
    CONSTRAINT chk_squad_status CHECK (status IN ('IDLE', 'MARCHING', 'GARRISONED')),
    CONSTRAINT uq_player_squad_slot UNIQUE (season_id, player_id, slot_index)
);

CREATE TABLE IF NOT EXISTS vertical_game.marches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    season_id UUID NOT NULL REFERENCES vertical_game.seasons(id) ON DELETE CASCADE,
    player_id UUID NOT NULL REFERENCES vertical_game.players(id) ON DELETE CASCADE,
    squad_id UUID NOT NULL REFERENCES vertical_game.squads(id) ON DELETE CASCADE,
    action_type TEXT NOT NULL DEFAULT 'OCCUPY',
    origin_q INT NOT NULL,
    origin_r INT NOT NULL,
    target_q INT NOT NULL,
    target_r INT NOT NULL,
    departed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    arrives_at TIMESTAMPTZ NOT NULL,
    status TEXT NOT NULL DEFAULT 'MARCHING',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_march_action CHECK (action_type IN ('OCCUPY', 'SIEGE', 'REINFORCE', 'RETURN')),
    CONSTRAINT chk_march_status CHECK (status IN ('MARCHING', 'RESOLVED', 'CANCELLED'))
);

CREATE TABLE IF NOT EXISTS vertical_game.city_siege_contributions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    season_id UUID NOT NULL REFERENCES vertical_game.seasons(id) ON DELETE CASCADE,
    city_id UUID NOT NULL REFERENCES vertical_game.cities(id) ON DELETE CASCADE,
    player_id UUID NOT NULL REFERENCES vertical_game.players(id) ON DELETE CASCADE,
    alliance_id UUID REFERENCES vertical_game.alliances(id) ON DELETE SET NULL,
    total_garrison_damage INT NOT NULL DEFAULT 0,
    total_siege_damage INT NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_city_contribution UNIQUE (season_id, city_id, player_id)
);

CREATE TABLE IF NOT EXISTS vertical_game.battle_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    season_id UUID NOT NULL REFERENCES vertical_game.seasons(id) ON DELETE CASCADE,
    march_id UUID REFERENCES vertical_game.marches(id) ON DELETE SET NULL,
    attacker_player_id UUID NOT NULL REFERENCES vertical_game.players(id) ON DELETE CASCADE,
    defender_player_id UUID REFERENCES vertical_game.players(id) ON DELETE SET NULL,
    target_q INT NOT NULL,
    target_r INT NOT NULL,
    city_id UUID REFERENCES vertical_game.cities(id) ON DELETE SET NULL,
    outcome TEXT NOT NULL,
    attacker_losses INT NOT NULL DEFAULT 0,
    defender_losses INT NOT NULL DEFAULT 0,
    siege_damage INT NOT NULL DEFAULT 0,
    rounds_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    summary TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_battle_outcome CHECK (outcome IN ('VICTORY', 'DEFEAT', 'DRAW'))
);

CREATE INDEX IF NOT EXISTS idx_vg_players_season_user ON vertical_game.players(season_id, user_id);
CREATE INDEX IF NOT EXISTS idx_vg_hex_owner ON vertical_game.hex_tiles(season_id, owner_player_id);
CREATE INDEX IF NOT EXISTS idx_vg_hex_city ON vertical_game.hex_tiles(city_id) WHERE city_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_vg_marches_active ON vertical_game.marches(season_id, status, arrives_at) WHERE status = 'MARCHING';
CREATE INDEX IF NOT EXISTS idx_vg_battle_attacker ON vertical_game.battle_reports(attacker_player_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_vg_battle_defender ON vertical_game.battle_reports(defender_player_id, created_at DESC) WHERE defender_player_id IS NOT NULL;

GRANT SELECT ON ALL TABLES IN SCHEMA vertical_game TO anon, authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA vertical_game TO service_role;

ALTER TABLE vertical_game.seasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE vertical_game.alliances ENABLE ROW LEVEL SECURITY;
ALTER TABLE vertical_game.alliance_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE vertical_game.players ENABLE ROW LEVEL SECURITY;
ALTER TABLE vertical_game.cities ENABLE ROW LEVEL SECURITY;
ALTER TABLE vertical_game.city_donation_bounties ENABLE ROW LEVEL SECURITY;
ALTER TABLE vertical_game.hex_tiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE vertical_game.generals ENABLE ROW LEVEL SECURITY;
ALTER TABLE vertical_game.player_generals ENABLE ROW LEVEL SECURITY;
ALTER TABLE vertical_game.squads ENABLE ROW LEVEL SECURITY;
ALTER TABLE vertical_game.marches ENABLE ROW LEVEL SECURITY;
ALTER TABLE vertical_game.city_siege_contributions ENABLE ROW LEVEL SECURITY;
ALTER TABLE vertical_game.battle_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY vg_seasons_read ON vertical_game.seasons FOR SELECT USING (true);
CREATE POLICY vg_alliances_read ON vertical_game.alliances FOR SELECT USING (true);
CREATE POLICY vg_alliance_members_read ON vertical_game.alliance_members FOR SELECT USING (true);
CREATE POLICY vg_cities_read ON vertical_game.cities FOR SELECT USING (true);
CREATE POLICY vg_bounties_read ON vertical_game.city_donation_bounties FOR SELECT USING (true);
CREATE POLICY vg_hex_tiles_read ON vertical_game.hex_tiles FOR SELECT USING (true);
CREATE POLICY vg_generals_read ON vertical_game.generals FOR SELECT USING (true);
CREATE POLICY vg_contributions_read ON vertical_game.city_siege_contributions FOR SELECT USING (true);
CREATE POLICY vg_players_read ON vertical_game.players FOR SELECT TO authenticated USING (true);

CREATE POLICY vg_player_generals_read_own ON vertical_game.player_generals
    FOR SELECT TO authenticated
    USING (EXISTS (SELECT 1 FROM vertical_game.players p WHERE p.id = player_id AND p.user_id = (select auth.uid())));

CREATE POLICY vg_squads_read_own ON vertical_game.squads
    FOR SELECT TO authenticated
    USING (EXISTS (SELECT 1 FROM vertical_game.players p WHERE p.id = player_id AND p.user_id = (select auth.uid())));

CREATE POLICY vg_marches_read_active_or_own ON vertical_game.marches
    FOR SELECT TO authenticated
    USING (
        status = 'MARCHING'
        OR EXISTS (SELECT 1 FROM vertical_game.players p WHERE p.id = player_id AND p.user_id = (select auth.uid()))
    );

CREATE POLICY vg_battle_reports_read_own ON vertical_game.battle_reports
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM vertical_game.players p
            WHERE (p.id = attacker_player_id OR p.id = defender_player_id)
              AND p.user_id = (select auth.uid())
        )
    );

CREATE OR REPLACE FUNCTION vertical_game.rpc_sync_and_spend_resources(
    p_player_id UUID,
    p_food_cost NUMERIC DEFAULT 0,
    p_wood_cost NUMERIC DEFAULT 0,
    p_iron_cost NUMERIC DEFAULT 0,
    p_stone_cost NUMERIC DEFAULT 0,
    p_gold_cost NUMERIC DEFAULT 0,
    p_building_key TEXT DEFAULT NULL,
    p_recruit_troops INT DEFAULT 0
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
DECLARE
    v_player vertical_game.players%ROWTYPE;
    v_season vertical_game.seasons%ROWTYPE;
    v_elapsed_hours NUMERIC;
    v_new_food NUMERIC;
    v_new_wood NUMERIC;
    v_new_iron NUMERIC;
    v_new_stone NUMERIC;
    v_new_gold NUMERIC;
    v_buildings JSONB;
    v_cur_level INT;
    v_new_cap INT;
    v_new_max_reserve INT;
    v_new_reserve INT;
    v_rate_boost INT := 0;
BEGIN
    SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'PLAYER_NOT_FOUND';
    END IF;

    SELECT * INTO v_season FROM vertical_game.seasons WHERE id = v_player.season_id;
    v_elapsed_hours := GREATEST(0, EXTRACT(EPOCH FROM (now() - v_player.last_synced_at)) / 3600.0) * COALESCE(v_season.speed_multiplier, 1.0);

    v_new_food  := LEAST(v_player.storage_cap, v_player.food  + v_player.hourly_food_rate  * v_elapsed_hours);
    v_new_wood  := LEAST(v_player.storage_cap, v_player.wood  + v_player.hourly_wood_rate  * v_elapsed_hours);
    v_new_iron  := LEAST(v_player.storage_cap, v_player.iron  + v_player.hourly_iron_rate  * v_elapsed_hours);
    v_new_stone := LEAST(v_player.storage_cap, v_player.stone + v_player.hourly_stone_rate * v_elapsed_hours);
    v_new_gold  := v_player.gold + v_player.hourly_gold_rate * v_elapsed_hours;

    IF v_new_food < p_food_cost OR v_new_wood < p_wood_cost OR v_new_iron < p_iron_cost
       OR v_new_stone < p_stone_cost OR v_new_gold < p_gold_cost THEN
        RAISE EXCEPTION 'INSUFFICIENT_RESOURCES';
    END IF;

    v_new_food  := v_new_food  - p_food_cost;
    v_new_wood  := v_new_wood  - p_wood_cost;
    v_new_iron  := v_new_iron  - p_iron_cost;
    v_new_stone := v_new_stone - p_stone_cost;
    v_new_gold  := v_new_gold  - p_gold_cost;

    v_buildings := v_player.buildings_json;
    v_new_cap := v_player.storage_cap;
    v_new_max_reserve := v_player.max_reserve_troops;
    v_new_reserve := LEAST(v_player.max_reserve_troops, v_player.reserve_troops + GREATEST(0, p_recruit_troops));

    IF p_building_key IS NOT NULL THEN
        v_cur_level := COALESCE((v_buildings ->> p_building_key)::INT, 0);
        IF v_cur_level >= 10 THEN
            RAISE EXCEPTION 'MAX_BUILDING_LEVEL';
        END IF;
        v_buildings := jsonb_set(v_buildings, ARRAY[p_building_key], to_jsonb(v_cur_level + 1));

        IF p_building_key = 'warehouse' THEN
            v_new_cap := v_new_cap + 15000;
        ELSIF p_building_key = 'barracks' THEN
            v_new_max_reserve := v_new_max_reserve + 2000;
        ELSIF p_building_key IN ('farm', 'lumber', 'iron_mine', 'quarry', 'hall') THEN
            v_rate_boost := 180;
        END IF;
    END IF;

    UPDATE vertical_game.players
    SET
        food = v_new_food,
        wood = v_new_wood,
        iron = v_new_iron,
        stone = v_new_stone,
        gold = v_new_gold,
        hourly_food_rate  = hourly_food_rate  + CASE WHEN p_building_key = 'farm' THEN v_rate_boost ELSE 0 END,
        hourly_wood_rate  = hourly_wood_rate  + CASE WHEN p_building_key = 'lumber' THEN v_rate_boost ELSE 0 END,
        hourly_iron_rate  = hourly_iron_rate  + CASE WHEN p_building_key = 'iron_mine' THEN v_rate_boost ELSE 0 END,
        hourly_stone_rate = hourly_stone_rate + CASE WHEN p_building_key = 'quarry' THEN v_rate_boost ELSE 0 END,
        hourly_gold_rate  = hourly_gold_rate  + CASE WHEN p_building_key = 'hall' THEN 120 ELSE 0 END,
        fame_max_tiles    = fame_max_tiles    + CASE WHEN p_building_key = 'hall' THEN 5 ELSE 0 END,
        storage_cap = v_new_cap,
        max_reserve_troops = v_new_max_reserve,
        reserve_troops = v_new_reserve,
        buildings_json = v_buildings,
        last_synced_at = now(),
        updated_at = now()
    WHERE id = p_player_id;

    RETURN jsonb_build_object(
        'food', floor(v_new_food),
        'wood', floor(v_new_wood),
        'iron', floor(v_new_iron),
        'stone', floor(v_new_stone),
        'gold', floor(v_new_gold),
        'reserve_troops', v_new_reserve,
        'buildings_json', v_buildings
    );
END;
$$;

CREATE OR REPLACE FUNCTION vertical_game.rpc_apply_battle_and_capture(
    p_march_id UUID,
    p_outcome TEXT,
    p_attacker_losses INT,
    p_defender_losses INT,
    p_siege_damage INT,
    p_rounds_json JSONB,
    p_summary TEXT,
    p_new_garrison_power INT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
DECLARE
    v_march vertical_game.marches%ROWTYPE;
    v_tile vertical_game.hex_tiles%ROWTYPE;
    v_squad vertical_game.squads%ROWTYPE;
    v_player vertical_game.players%ROWTYPE;
    v_season vertical_game.seasons%ROWTYPE;
    v_city vertical_game.cities%ROWTYPE;
    v_report_id UUID;
    v_remaining_troops INT;
    v_captured BOOLEAN := FALSE;
    v_city_captured BOOLEAN := FALSE;
    v_new_durability INT;
    v_hold_until TIMESTAMPTZ;
BEGIN
    SELECT * INTO v_march FROM vertical_game.marches WHERE id = p_march_id FOR UPDATE;
    IF NOT FOUND OR v_march.status <> 'MARCHING' THEN
        RETURN jsonb_build_object('already_resolved', true);
    END IF;

    SELECT * INTO v_squad FROM vertical_game.squads WHERE id = v_march.squad_id FOR UPDATE;
    SELECT * INTO v_player FROM vertical_game.players WHERE id = v_march.player_id FOR UPDATE;
    SELECT * INTO v_season FROM vertical_game.seasons WHERE id = v_march.season_id;
    SELECT * INTO v_tile FROM vertical_game.hex_tiles
        WHERE season_id = v_march.season_id AND q = v_march.target_q AND r = v_march.target_r
        FOR UPDATE;

    v_remaining_troops := GREATEST(0, v_squad.troops_count - GREATEST(0, p_attacker_losses));

    INSERT INTO vertical_game.battle_reports (
        season_id, march_id, attacker_player_id, defender_player_id,
        target_q, target_r, city_id, outcome,
        attacker_losses, defender_losses, siege_damage, rounds_json, summary
    ) VALUES (
        v_march.season_id, v_march.id, v_march.player_id, v_tile.owner_player_id,
        v_march.target_q, v_march.target_r, v_tile.city_id, p_outcome,
        GREATEST(0, p_attacker_losses), GREATEST(0, p_defender_losses), GREATEST(0, p_siege_damage),
        p_rounds_json, p_summary
    ) RETURNING id INTO v_report_id;

    IF v_tile.city_id IS NOT NULL THEN
        SELECT * INTO v_city FROM vertical_game.cities WHERE id = v_tile.city_id FOR UPDATE;

        IF v_city.status IN ('OPEN', 'HOLDING') THEN
            INSERT INTO vertical_game.city_siege_contributions (
                season_id, city_id, player_id, alliance_id, total_garrison_damage, total_siege_damage
            ) VALUES (
                v_march.season_id, v_city.id, v_player.id, v_player.alliance_id,
                GREATEST(0, p_defender_losses), GREATEST(0, p_siege_damage)
            )
            ON CONFLICT (season_id, city_id, player_id)
            DO UPDATE SET
                total_garrison_damage = vertical_game.city_siege_contributions.total_garrison_damage + EXCLUDED.total_garrison_damage,
                total_siege_damage    = vertical_game.city_siege_contributions.total_siege_damage + EXCLUDED.total_siege_damage,
                updated_at = now();

            IF p_outcome = 'VICTORY' THEN
                v_new_durability := GREATEST(0, v_city.current_durability - GREATEST(1, p_siege_damage));

                IF v_new_durability = 0 THEN
                    v_city_captured := TRUE;
                    v_captured := TRUE;
                    v_hold_until := now() + make_interval(secs => v_season.hold_duration_seconds);

                    UPDATE vertical_game.cities
                    SET
                        owner_player_id = v_player.id,
                        owner_alliance_id = v_player.alliance_id,
                        current_durability = v_city.max_durability,
                        garrison_power = GREATEST(300, v_remaining_troops / 2),
                        occupied_at = now(),
                        hold_confirmed_at = v_hold_until,
                        status = 'HOLDING',
                        updated_at = now()
                    WHERE id = v_city.id;

                    UPDATE vertical_game.city_donation_bounties
                    SET status = 'HOLDING', updated_at = now()
                    WHERE city_id = v_city.id AND status <> 'DONATED';

                    UPDATE vertical_game.hex_tiles
                    SET
                        owner_player_id = v_player.id,
                        owner_alliance_id = v_player.alliance_id,
                        garrison_power = GREATEST(300, v_remaining_troops / 2),
                        captured_at = now()
                    WHERE season_id = v_march.season_id AND q = v_march.target_q AND r = v_march.target_r;
                ELSE
                    UPDATE vertical_game.cities
                    SET
                        current_durability = v_new_durability,
                        garrison_power = GREATEST(0, p_new_garrison_power),
                        updated_at = now()
                    WHERE id = v_city.id;

                    UPDATE vertical_game.hex_tiles
                    SET garrison_power = GREATEST(0, p_new_garrison_power)
                    WHERE season_id = v_march.season_id AND q = v_march.target_q AND r = v_march.target_r;
                END IF;
            END IF;
        END IF;
    ELSE
        IF p_outcome = 'VICTORY' THEN
            v_captured := TRUE;
            UPDATE vertical_game.hex_tiles
            SET
                owner_player_id = v_player.id,
                owner_alliance_id = v_player.alliance_id,
                garrison_power = GREATEST(100, v_tile.resource_level * 120),
                captured_at = now()
            WHERE season_id = v_march.season_id AND q = v_march.target_q AND r = v_march.target_r;

            UPDATE vertical_game.players
            SET
                hourly_food_rate  = hourly_food_rate  + CASE WHEN v_tile.resource_type = 'FOOD'  THEN v_tile.resource_level * 90 ELSE 0 END,
                hourly_wood_rate  = hourly_wood_rate  + CASE WHEN v_tile.resource_type = 'WOOD'  THEN v_tile.resource_level * 90 ELSE 0 END,
                hourly_iron_rate  = hourly_iron_rate  + CASE WHEN v_tile.resource_type = 'IRON'  THEN v_tile.resource_level * 75 ELSE 0 END,
                hourly_stone_rate = hourly_stone_rate + CASE WHEN v_tile.resource_type = 'STONE' THEN v_tile.resource_level * 75 ELSE 0 END,
                hourly_gold_rate  = hourly_gold_rate  + CASE WHEN v_tile.resource_type = 'GOLD'  THEN v_tile.resource_level * 50 ELSE 0 END,
                updated_at = now()
            WHERE id = v_player.id;
        END IF;
    END IF;

    UPDATE vertical_game.squads
    SET
        troops_count = v_remaining_troops,
        status = 'IDLE',
        current_q = v_player.home_q,
        current_r = v_player.home_r,
        updated_at = now()
    WHERE id = v_squad.id;

    UPDATE vertical_game.marches
    SET status = 'RESOLVED'
    WHERE id = v_march.id;

    RETURN jsonb_build_object(
        'already_resolved', false,
        'report_id', v_report_id,
        'captured', v_captured,
        'city_captured', v_city_captured,
        'remaining_troops', v_remaining_troops
    );
END;
$$;

CREATE OR REPLACE FUNCTION vertical_game.rpc_confirm_city_donation_hold(
    p_city_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
DECLARE
    v_city vertical_game.cities%ROWTYPE;
    v_bounty vertical_game.city_donation_bounties%ROWTYPE;
    v_mvp_player_id UUID;
    v_mvp_nickname TEXT;
    v_alliance_name TEXT;
    v_winner_label TEXT;
BEGIN
    SELECT * INTO v_city FROM vertical_game.cities WHERE id = p_city_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'CITY_NOT_FOUND';
    END IF;

    IF v_city.status <> 'HOLDING' OR v_city.hold_confirmed_at IS NULL OR now() < v_city.hold_confirmed_at THEN
        RETURN jsonb_build_object('confirmed', false, 'reason', 'HOLD_NOT_COMPLETED');
    END IF;

    SELECT * INTO v_bounty FROM vertical_game.city_donation_bounties WHERE city_id = p_city_id FOR UPDATE;

    SELECT c.player_id, p.nickname
    INTO v_mvp_player_id, v_mvp_nickname
    FROM vertical_game.city_siege_contributions c
    JOIN vertical_game.players p ON p.id = c.player_id
    WHERE c.city_id = p_city_id
      AND (
          (v_city.owner_alliance_id IS NOT NULL AND c.alliance_id = v_city.owner_alliance_id)
          OR (v_city.owner_alliance_id IS NULL AND c.player_id = v_city.owner_player_id)
      )
    ORDER BY (c.total_siege_damage * 2 + c.total_garrison_damage) DESC
    LIMIT 1;

    IF v_mvp_player_id IS NULL THEN
        v_mvp_player_id := v_city.owner_player_id;
        SELECT nickname INTO v_mvp_nickname FROM vertical_game.players WHERE id = v_city.owner_player_id;
    END IF;

    IF v_city.owner_alliance_id IS NOT NULL THEN
        SELECT name INTO v_alliance_name FROM vertical_game.alliances WHERE id = v_city.owner_alliance_id;
        v_winner_label := format('[%s] %s (공성 MVP)', COALESCE(v_alliance_name, '연맹'), COALESCE(v_mvp_nickname, '군주'));
    ELSE
        v_winner_label := format('%s 군주', COALESCE(v_mvp_nickname, '무명'));
    END IF;

    UPDATE vertical_game.cities
    SET status = 'DONATED', updated_at = now()
    WHERE id = p_city_id;

    UPDATE vertical_game.city_donation_bounties
    SET
        status = 'DONATED',
        winner_label = v_winner_label,
        winner_alliance_id = v_city.owner_alliance_id,
        mvp_player_id = v_mvp_player_id,
        confirmed_at = now(),
        updated_at = now()
    WHERE city_id = p_city_id;

    IF v_city.owner_alliance_id IS NOT NULL AND v_bounty.id IS NOT NULL THEN
        UPDATE vertical_game.alliances
        SET total_donated_krw = total_donated_krw + v_bounty.estimated_value_krw
        WHERE id = v_city.owner_alliance_id;
    END IF;

    RETURN jsonb_build_object(
        'confirmed', true,
        'city_name', v_city.name,
        'winner_label', v_winner_label,
        'bounty_title', v_bounty.bounty_title
    );
END;
$$;

REVOKE ALL ON FUNCTION vertical_game.rpc_sync_and_spend_resources(UUID, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, TEXT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_sync_and_spend_resources(UUID, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, TEXT, INT) TO service_role;

REVOKE ALL ON FUNCTION vertical_game.rpc_apply_battle_and_capture(UUID, TEXT, INT, INT, INT, JSONB, TEXT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_apply_battle_and_capture(UUID, TEXT, INT, INT, INT, JSONB, TEXT, INT) TO service_role;

REVOKE ALL ON FUNCTION vertical_game.rpc_confirm_city_donation_hold(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_confirm_city_donation_hold(UUID) TO service_role;

ALTER ROLE authenticator SET pgrst.db_schemas = 'public, graphql_public, prediction, economy, user, forum, donation, consume, cron, ranking, demographic_data, oauth_provider, study_cycle, feed, vertical_housing, vertical_game';
NOTIFY pgrst, 'reload config';
