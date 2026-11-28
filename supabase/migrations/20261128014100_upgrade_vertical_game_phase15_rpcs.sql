-- ==============================================================================
-- Phase 1.5 Upgrade: 가챠 천장(30회) · 장수 경험치/레벨업 · 영토 포기 · 연맹 · AI 군웅 틱
-- ==============================================================================

ALTER TABLE vertical_game.players
    ADD COLUMN IF NOT EXISTS gacha_pity_count INT NOT NULL DEFAULT 0;

ALTER TABLE vertical_game.seasons
    ADD COLUMN IF NOT EXISTS last_ai_tick_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE OR REPLACE FUNCTION vertical_game.rpc_apply_battle_and_capture(
    p_march_id UUID, p_outcome TEXT, p_attacker_losses INT, p_defender_losses INT,
    p_siege_damage INT, p_rounds_json JSONB, p_summary TEXT, p_new_garrison_power INT
) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = vertical_game, public AS $$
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
    v_exp_gain INT;
BEGIN
    SELECT * INTO v_march FROM vertical_game.marches WHERE id = p_march_id FOR UPDATE;
    IF NOT FOUND OR v_march.status <> 'MARCHING' THEN RETURN jsonb_build_object('already_resolved', true); END IF;
    SELECT * INTO v_squad FROM vertical_game.squads WHERE id = v_march.squad_id FOR UPDATE;
    SELECT * INTO v_player FROM vertical_game.players WHERE id = v_march.player_id FOR UPDATE;
    SELECT * INTO v_season FROM vertical_game.seasons WHERE id = v_march.season_id;
    SELECT * INTO v_tile FROM vertical_game.hex_tiles WHERE season_id = v_march.season_id AND q = v_march.target_q AND r = v_march.target_r FOR UPDATE;

    v_remaining_troops := GREATEST(0, v_squad.troops_count - GREATEST(0, p_attacker_losses));
    INSERT INTO vertical_game.battle_reports (
        season_id, march_id, attacker_player_id, defender_player_id, target_q, target_r, city_id,
        outcome, attacker_losses, defender_losses, siege_damage, rounds_json, summary
    ) VALUES (
        v_march.season_id, v_march.id, v_march.player_id, v_tile.owner_player_id, v_march.target_q, v_march.target_r, v_tile.city_id,
        p_outcome, GREATEST(0, p_attacker_losses), GREATEST(0, p_defender_losses), GREATEST(0, p_siege_damage), p_rounds_json, p_summary
    ) RETURNING id INTO v_report_id;

    v_exp_gain := GREATEST(40, (GREATEST(0, p_defender_losses) / 3) + CASE WHEN p_outcome = 'VICTORY' THEN 120 ELSE 40 END);
    UPDATE vertical_game.player_generals
    SET exp = exp + v_exp_gain, level = LEAST(50, 1 + ((exp + v_exp_gain) / 250))
    WHERE id IN (v_squad.commander_pg_id, v_squad.vice1_pg_id, v_squad.vice2_pg_id);

    IF v_tile.city_id IS NOT NULL THEN
        SELECT * INTO v_city FROM vertical_game.cities WHERE id = v_tile.city_id FOR UPDATE;
        IF v_city.status IN ('OPEN', 'HOLDING') THEN
            INSERT INTO vertical_game.city_siege_contributions (season_id, city_id, player_id, alliance_id, total_garrison_damage, total_siege_damage)
            VALUES (v_march.season_id, v_city.id, v_player.id, v_player.alliance_id, GREATEST(0, p_defender_losses), GREATEST(0, p_siege_damage))
            ON CONFLICT (season_id, city_id, player_id)
            DO UPDATE SET total_garrison_damage = vertical_game.city_siege_contributions.total_garrison_damage + EXCLUDED.total_garrison_damage,
                          total_siege_damage = vertical_game.city_siege_contributions.total_siege_damage + EXCLUDED.total_siege_damage, updated_at = now();

            IF p_outcome = 'VICTORY' THEN
                v_new_durability := GREATEST(0, v_city.current_durability - GREATEST(1, p_siege_damage));
                IF v_new_durability = 0 THEN
                    v_city_captured := TRUE; v_captured := TRUE;
                    v_hold_until := now() + make_interval(secs => v_season.hold_duration_seconds);
                    UPDATE vertical_game.cities SET owner_player_id = v_player.id, owner_alliance_id = v_player.alliance_id,
                        current_durability = v_city.max_durability, garrison_power = GREATEST(300, v_remaining_troops / 2),
                        occupied_at = now(), hold_confirmed_at = v_hold_until, status = 'HOLDING', updated_at = now() WHERE id = v_city.id;
                    UPDATE vertical_game.city_donation_bounties SET status = 'HOLDING', updated_at = now() WHERE city_id = v_city.id AND status <> 'DONATED';
                    UPDATE vertical_game.hex_tiles SET owner_player_id = v_player.id, owner_alliance_id = v_player.alliance_id,
                        garrison_power = GREATEST(300, v_remaining_troops / 2), captured_at = now() WHERE season_id = v_march.season_id AND q = v_march.target_q AND r = v_march.target_r;
                ELSE
                    UPDATE vertical_game.cities SET current_durability = v_new_durability, garrison_power = GREATEST(0, p_new_garrison_power), updated_at = now() WHERE id = v_city.id;
                    UPDATE vertical_game.hex_tiles SET garrison_power = GREATEST(0, p_new_garrison_power) WHERE season_id = v_march.season_id AND q = v_march.target_q AND r = v_march.target_r;
                END IF;
            END IF;
        END IF;
    ELSE
        IF p_outcome = 'VICTORY' THEN
            v_captured := TRUE;
            UPDATE vertical_game.hex_tiles SET owner_player_id = v_player.id, owner_alliance_id = v_player.alliance_id,
                garrison_power = GREATEST(100, v_tile.resource_level * 120), captured_at = now()
            WHERE season_id = v_march.season_id AND q = v_march.target_q AND r = v_march.target_r;
            UPDATE vertical_game.players SET
                hourly_food_rate  = hourly_food_rate  + CASE WHEN v_tile.resource_type = 'FOOD'  THEN v_tile.resource_level * 90 ELSE 0 END,
                hourly_wood_rate  = hourly_wood_rate  + CASE WHEN v_tile.resource_type = 'WOOD'  THEN v_tile.resource_level * 90 ELSE 0 END,
                hourly_iron_rate  = hourly_iron_rate  + CASE WHEN v_tile.resource_type = 'IRON'  THEN v_tile.resource_level * 75 ELSE 0 END,
                hourly_stone_rate = hourly_stone_rate + CASE WHEN v_tile.resource_type = 'STONE' THEN v_tile.resource_level * 75 ELSE 0 END,
                hourly_gold_rate  = hourly_gold_rate  + CASE WHEN v_tile.resource_type = 'GOLD'  THEN v_tile.resource_level * 50 ELSE 0 END,
                updated_at = now() WHERE id = v_player.id;
        END IF;
    END IF;

    UPDATE vertical_game.squads SET troops_count = v_remaining_troops, status = 'IDLE', current_q = v_player.home_q, current_r = v_player.home_r, updated_at = now() WHERE id = v_squad.id;
    UPDATE vertical_game.marches SET status = 'RESOLVED' WHERE id = v_march.id;
    RETURN jsonb_build_object('already_resolved', false, 'report_id', v_report_id, 'captured', v_captured, 'city_captured', v_city_captured, 'remaining_troops', v_remaining_troops, 'exp_gain', v_exp_gain);
END;
$$;

CREATE OR REPLACE FUNCTION vertical_game.rpc_abandon_tile(p_player_id UUID, p_q INT, p_r INT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = vertical_game, public AS $$
DECLARE v_player vertical_game.players%ROWTYPE; v_tile vertical_game.hex_tiles%ROWTYPE;
BEGIN
    SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'PLAYER_NOT_FOUND'; END IF;
    IF v_player.home_q = p_q AND v_player.home_r = p_r THEN RAISE EXCEPTION 'CANNOT_ABANDON_HOME'; END IF;
    SELECT * INTO v_tile FROM vertical_game.hex_tiles WHERE season_id = v_player.season_id AND q = p_q AND r = p_r FOR UPDATE;
    IF NOT FOUND OR v_tile.owner_player_id <> p_player_id THEN RAISE EXCEPTION 'NOT_TILE_OWNER'; END IF;
    IF v_tile.city_id IS NOT NULL THEN RAISE EXCEPTION 'CANNOT_ABANDON_CITY'; END IF;
    UPDATE vertical_game.hex_tiles SET owner_player_id = NULL, owner_alliance_id = NULL, captured_at = NULL, garrison_power = GREATEST(150, v_tile.resource_level * 180)
    WHERE season_id = v_player.season_id AND q = p_q AND r = p_r;
    UPDATE vertical_game.players SET
        hourly_food_rate  = GREATEST(300, hourly_food_rate  - CASE WHEN v_tile.resource_type = 'FOOD'  THEN v_tile.resource_level * 90 ELSE 0 END),
        hourly_wood_rate  = GREATEST(300, hourly_wood_rate  - CASE WHEN v_tile.resource_type = 'WOOD'  THEN v_tile.resource_level * 90 ELSE 0 END),
        hourly_iron_rate  = GREATEST(250, hourly_iron_rate  - CASE WHEN v_tile.resource_type = 'IRON'  THEN v_tile.resource_level * 75 ELSE 0 END),
        hourly_stone_rate = GREATEST(250, hourly_stone_rate - CASE WHEN v_tile.resource_type = 'STONE' THEN v_tile.resource_level * 75 ELSE 0 END),
        hourly_gold_rate  = GREATEST(150, hourly_gold_rate  - CASE WHEN v_tile.resource_type = 'GOLD'  THEN v_tile.resource_level * 50 ELSE 0 END),
        updated_at = now() WHERE id = p_player_id;
    RETURN jsonb_build_object('abandoned', true, 'q', p_q, 'r', p_r);
END;
$$;

CREATE OR REPLACE FUNCTION vertical_game.rpc_gacha_recruit(p_player_id UUID, p_gold_cost NUMERIC, p_picked_general_ids UUID[], p_new_pity_count INT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = vertical_game, public AS $$
DECLARE
    v_player vertical_game.players%ROWTYPE; v_season vertical_game.seasons%ROWTYPE;
    v_elapsed_hours NUMERIC; v_new_gold NUMERIC; v_gid UUID; v_existing_id UUID; v_results JSONB := '[]'::jsonb;
BEGIN
    SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'PLAYER_NOT_FOUND'; END IF;
    SELECT * INTO v_season FROM vertical_game.seasons WHERE id = v_player.season_id;
    v_elapsed_hours := GREATEST(0, EXTRACT(EPOCH FROM (now() - v_player.last_synced_at)) / 3600.0) * COALESCE(v_season.speed_multiplier, 1.0);
    v_new_gold := v_player.gold + v_player.hourly_gold_rate * v_elapsed_hours;
    IF v_new_gold < p_gold_cost THEN RAISE EXCEPTION 'INSUFFICIENT_GOLD'; END IF;
    UPDATE vertical_game.players SET
        food = LEAST(storage_cap, food + hourly_food_rate * v_elapsed_hours), wood = LEAST(storage_cap, wood + hourly_wood_rate * v_elapsed_hours),
        iron = LEAST(storage_cap, iron + hourly_iron_rate * v_elapsed_hours), stone = LEAST(storage_cap, stone + hourly_stone_rate * v_elapsed_hours),
        gold = v_new_gold - p_gold_cost, gacha_pity_count = GREATEST(0, p_new_pity_count), last_synced_at = now(), updated_at = now() WHERE id = p_player_id;
    FOREACH v_gid IN ARRAY p_picked_general_ids LOOP
        SELECT id INTO v_existing_id FROM vertical_game.player_generals WHERE season_id = v_player.season_id AND player_id = p_player_id AND general_id = v_gid;
        IF v_existing_id IS NOT NULL THEN
            UPDATE vertical_game.player_generals SET stars = LEAST(5, stars + 1), exp = exp + 200, level = LEAST(50, 1 + ((exp + 200) / 250)) WHERE id = v_existing_id;
            v_results := v_results || jsonb_build_object('general_id', v_gid, 'is_duplicate', true);
        ELSE
            INSERT INTO vertical_game.player_generals (season_id, player_id, general_id, level, exp) VALUES (v_player.season_id, p_player_id, v_gid, 1, 0);
            v_results := v_results || jsonb_build_object('general_id', v_gid, 'is_duplicate', false);
        END IF;
    END LOOP;
    RETURN jsonb_build_object('remaining_gold', floor(v_new_gold - p_gold_cost), 'pity_count', p_new_pity_count, 'results', v_results);
END;
$$;

CREATE OR REPLACE FUNCTION vertical_game.rpc_manage_alliance(p_player_id UUID, p_action TEXT, p_name TEXT DEFAULT NULL, p_tag TEXT DEFAULT NULL, p_banner_color TEXT DEFAULT '#2E8B75', p_alliance_id UUID DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = vertical_game, public AS $$
DECLARE v_player vertical_game.players%ROWTYPE; v_target_alliance_id UUID;
BEGIN
    SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'PLAYER_NOT_FOUND'; END IF;
    IF p_action = 'CREATE' THEN
        IF v_player.alliance_id IS NOT NULL THEN RAISE EXCEPTION 'ALREADY_IN_ALLIANCE'; END IF;
        INSERT INTO vertical_game.alliances (season_id, name, tag, banner_color, leader_player_id) VALUES (v_player.season_id, trim(p_name), trim(p_tag), COALESCE(p_banner_color, '#2E8B75'), p_player_id) RETURNING id INTO v_target_alliance_id;
        INSERT INTO vertical_game.alliance_members (alliance_id, player_id, role) VALUES (v_target_alliance_id, p_player_id, 'LEADER');
        UPDATE vertical_game.players SET alliance_id = v_target_alliance_id, updated_at = now() WHERE id = p_player_id;
        UPDATE vertical_game.hex_tiles SET owner_alliance_id = v_target_alliance_id WHERE season_id = v_player.season_id AND owner_player_id = p_player_id;
        RETURN jsonb_build_object('alliance_id', v_target_alliance_id, 'action', 'CREATE');
    ELSIF p_action = 'JOIN' THEN
        IF v_player.alliance_id IS NOT NULL THEN RAISE EXCEPTION 'ALREADY_IN_ALLIANCE'; END IF;
        IF p_alliance_id IS NULL THEN RAISE EXCEPTION 'ALLIANCE_REQUIRED'; END IF;
        INSERT INTO vertical_game.alliance_members (alliance_id, player_id, role) VALUES (p_alliance_id, p_player_id, 'MEMBER');
        UPDATE vertical_game.players SET alliance_id = p_alliance_id, updated_at = now() WHERE id = p_player_id;
        UPDATE vertical_game.hex_tiles SET owner_alliance_id = p_alliance_id WHERE season_id = v_player.season_id AND owner_player_id = p_player_id;
        RETURN jsonb_build_object('alliance_id', p_alliance_id, 'action', 'JOIN');
    ELSIF p_action = 'LEAVE' THEN
        IF v_player.alliance_id IS NULL THEN RAISE EXCEPTION 'NOT_IN_ALLIANCE'; END IF;
        DELETE FROM vertical_game.alliance_members WHERE alliance_id = v_player.alliance_id AND player_id = p_player_id;
        UPDATE vertical_game.players SET alliance_id = NULL, updated_at = now() WHERE id = p_player_id;
        UPDATE vertical_game.hex_tiles SET owner_alliance_id = NULL WHERE season_id = v_player.season_id AND owner_player_id = p_player_id;
        RETURN jsonb_build_object('alliance_id', NULL, 'action', 'LEAVE');
    ELSE RAISE EXCEPTION 'INVALID_ACTION'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION vertical_game.rpc_run_ai_faction_tick(p_season_id UUID)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = vertical_game, public AS $$
DECLARE v_season vertical_game.seasons%ROWTYPE; v_ai RECORD; v_target RECORD; v_expanded INT := 0;
BEGIN
    SELECT * INTO v_season FROM vertical_game.seasons WHERE id = p_season_id FOR UPDATE;
    IF NOT FOUND OR v_season.status <> 'ACTIVE' THEN RETURN jsonb_build_object('skipped', true); END IF;
    IF now() - v_season.last_ai_tick_at < interval '90 seconds' THEN RETURN jsonb_build_object('skipped', true, 'reason', 'COOLDOWN'); END IF;
    UPDATE vertical_game.seasons SET last_ai_tick_at = now() WHERE id = p_season_id;
    FOR v_ai IN SELECT id, nickname FROM vertical_game.players WHERE season_id = p_season_id AND faction_type = 'AI' LOOP
        IF (SELECT count(*) FROM vertical_game.hex_tiles WHERE season_id = p_season_id AND owner_player_id = v_ai.id) >= 35 THEN CONTINUE; END IF;
        SELECT t.q, t.r INTO v_target FROM vertical_game.hex_tiles t
        WHERE t.season_id = p_season_id AND t.owner_player_id IS NULL AND t.city_id IS NULL AND t.terrain NOT IN ('MOUNTAIN', 'RIVER')
          AND EXISTS (SELECT 1 FROM vertical_game.hex_tiles own WHERE own.season_id = p_season_id AND own.owner_player_id = v_ai.id
            AND ABS(own.q - t.q) <= 1 AND ABS(own.r - t.r) <= 1 AND ABS((own.q - t.q) + (own.r - t.r)) <= 1 AND NOT (own.q = t.q AND own.r = t.r))
        ORDER BY (ABS(t.q - 20) + ABS(t.r - 20)) ASC LIMIT 1;
        IF v_target.q IS NOT NULL THEN
            UPDATE vertical_game.hex_tiles SET owner_player_id = v_ai.id, captured_at = now() WHERE season_id = p_season_id AND q = v_target.q AND r = v_target.r;
            v_expanded := v_expanded + 1;
        END IF;
    END LOOP;
    RETURN jsonb_build_object('skipped', false, 'expanded_tiles', v_expanded);
END;
$$;

REVOKE ALL ON FUNCTION vertical_game.rpc_abandon_tile(UUID, INT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_abandon_tile(UUID, INT, INT) TO service_role;
REVOKE ALL ON FUNCTION vertical_game.rpc_gacha_recruit(UUID, NUMERIC, UUID[], INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_gacha_recruit(UUID, NUMERIC, UUID[], INT) TO service_role;
REVOKE ALL ON FUNCTION vertical_game.rpc_manage_alliance(UUID, TEXT, TEXT, TEXT, TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_manage_alliance(UUID, TEXT, TEXT, TEXT, TEXT, UUID) TO service_role;
REVOKE ALL ON FUNCTION vertical_game.rpc_run_ai_faction_tick(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_run_ai_faction_tick(UUID) TO service_role;
