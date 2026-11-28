-- ============================================================================
-- Sprint 1 보정 마이그레이션: 15종 보물 드랍/탐방 코드를 도메인 카탈로그(equipment-catalog.ts)와 100% 일치 동기화
-- 대상: vertical_game.rpc_apply_battle_and_capture, vertical_game.rpc_run_expedition_atomic
-- ============================================================================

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
    v_exp_gain INT;
    v_outbound_sec NUMERIC;
    v_return_sec INT;
    v_battle_ends TIMESTAMPTZ;
    v_return_arrives TIMESTAMPTZ;
    v_wounded_raw INT := 0;
    v_new_wounded INT := 0;
    v_wounded_recovered INT := 0;
    v_drop_hash BIGINT;
    v_should_drop BOOLEAN := FALSE;
    v_item_idx INT;
    v_dropped_item_code TEXT := NULL;
    -- 도메인 equipment-catalog.ts 15종 정본 코드와 1:1 일치
    v_item_codes CONSTANT TEXT[] := ARRAY[
        'QINGLONG_BLADE',   -- 1. 청룡언월도 (5성 무기)
        'FANGTIAN_HALBERD', -- 2. 방천화극 (5성 무기)
        'YITIAN_SWORD',     -- 3. 의천검 (4성 무기)
        'ZHANGBA_SPEAR',    -- 4. 장팔사모 (4성 무기)
        'FEATHER_FAN',      -- 5. 백우선 (5성 무기)
        'RED_HARE',         -- 6. 적토마 (5성 명마)
        'DILU_HORSE',       -- 7. 적로 (5성 명마)
        'JUEYING_HORSE',    -- 8. 절영 (4성 명마)
        'ZHAOHUANG_HORSE',  -- 9. 조황비전 (4성 명마)
        'WAR_STEED',        -- 10. 중원 준마 (3성 명마)
        'ART_OF_WAR',       -- 11. 손자병법 (5성 병서)
        'TAIPING_SCROLL',   -- 12. 태평요술 (5성 병서)
        'MENGDE_BOOK',      -- 13. 맹덕신서 (4성 병서)
        'SIX_STRATEGIES',   -- 14. 육도삼략 (4성 병서)
        'BASIC_TACTICS'     -- 15. 병법입문 (3성 병서)
    ];
    v_item_slots CONSTANT TEXT[] := ARRAY[
        'WEAPON', 'WEAPON', 'WEAPON', 'WEAPON', 'WEAPON',
        'MOUNT',  'MOUNT',  'MOUNT',  'MOUNT',  'MOUNT',
        'BOOK',   'BOOK',   'BOOK',   'BOOK',   'BOOK'
    ];
    v_item_rarities CONSTANT INT[] := ARRAY[
        5, 5, 4, 4, 5,
        5, 5, 4, 4, 3,
        5, 5, 4, 4, 3
    ];
BEGIN
    SELECT * INTO v_march FROM vertical_game.marches WHERE id = p_march_id FOR UPDATE;
    IF NOT FOUND OR v_march.status <> 'MARCHING' OR v_march.action_type = 'RETURN' THEN
        RETURN jsonb_build_object('already_resolved', true);
    END IF;

    SELECT * INTO v_squad FROM vertical_game.squads WHERE id = v_march.squad_id FOR UPDATE;
    SELECT * INTO v_player FROM vertical_game.players WHERE id = v_march.player_id FOR UPDATE;
    SELECT * INTO v_season FROM vertical_game.seasons WHERE id = v_march.season_id;
    SELECT * INTO v_tile FROM vertical_game.hex_tiles
        WHERE season_id = v_march.season_id AND q = v_march.target_q AND r = v_march.target_r
        FOR UPDATE;

    v_remaining_troops := GREATEST(0, v_squad.troops_count - GREATEST(0, p_attacker_losses));

    v_wounded_raw := FLOOR(GREATEST(0, p_attacker_losses) * 0.5)::INT;
    v_new_wounded := LEAST(GREATEST(0, v_player.max_reserve_troops * 2), v_player.wounded_troops + v_wounded_raw);
    v_wounded_recovered := GREATEST(0, v_new_wounded - v_player.wounded_troops);

    IF v_wounded_recovered > 0 THEN
        UPDATE vertical_game.players
        SET
            wounded_troops = v_new_wounded,
            updated_at = now()
        WHERE id = v_player.id;
    END IF;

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

    v_exp_gain := GREATEST(40, (GREATEST(0, p_defender_losses) / 3) + CASE WHEN p_outcome = 'VICTORY' THEN 120 ELSE 40 END);
    UPDATE vertical_game.player_generals
    SET
        exp = exp + v_exp_gain,
        level = LEAST(50, 1 + ((exp + v_exp_gain) / 250))
    WHERE id IN (v_squad.commander_pg_id, v_squad.vice1_pg_id, v_squad.vice2_pg_id);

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
                garrison_power = GREATEST(120, v_tile.resource_level * 140),
                captured_at = now()
            WHERE season_id = v_march.season_id AND q = v_march.target_q AND r = v_march.target_r;

            UPDATE vertical_game.players
            SET
                hourly_food_rate  = hourly_food_rate  + CASE WHEN v_tile.resource_type = 'FOOD'  THEN v_tile.resource_level * 95 ELSE 0 END,
                hourly_wood_rate  = hourly_wood_rate  + CASE WHEN v_tile.resource_type = 'WOOD'  THEN v_tile.resource_level * 95 ELSE 0 END,
                hourly_iron_rate  = hourly_iron_rate  + CASE WHEN v_tile.resource_type = 'IRON'  THEN v_tile.resource_level * 80 ELSE 0 END,
                hourly_stone_rate = hourly_stone_rate + CASE WHEN v_tile.resource_type = 'STONE' THEN v_tile.resource_level * 80 ELSE 0 END,
                hourly_gold_rate  = hourly_gold_rate  + CASE WHEN v_tile.resource_type = 'GOLD'  THEN v_tile.resource_level * 55 ELSE 0 END,
                updated_at = now()
            WHERE id = v_player.id;
        END IF;
    END IF;

    IF p_outcome = 'VICTORY' AND (v_tile.resource_level >= 5 OR v_tile.city_id IS NOT NULL) THEN
        v_drop_hash := ABS(hashtext(v_march.id::TEXT || ':' || v_march.target_q::TEXT || ':' || v_march.target_r::TEXT)::BIGINT);
        v_should_drop := (v_tile.city_id IS NOT NULL) OR ((v_drop_hash % 100) < 35);

        IF v_should_drop THEN
            v_item_idx := 1 + (ABS(hashtext(v_march.id::TEXT || ':drop_item')::BIGINT) % 15)::INT;
            v_dropped_item_code := v_item_codes[v_item_idx];

            INSERT INTO vertical_game.player_equipments (
                season_id, player_id, item_code, slot, rarity, obtained_from
            ) VALUES (
                v_march.season_id,
                v_player.id,
                v_item_codes[v_item_idx],
                v_item_slots[v_item_idx],
                v_item_rarities[v_item_idx],
                CASE WHEN v_tile.city_id IS NOT NULL THEN 'CITY_SIEGE' ELSE 'BATTLE_DROP' END
            );
        END IF;
    END IF;

    UPDATE vertical_game.marches
    SET status = 'RESOLVED', battle_outcome = p_outcome
    WHERE id = v_march.id;

    v_outbound_sec := GREATEST(4, EXTRACT(EPOCH FROM (v_march.arrives_at - v_march.departed_at)));
    v_return_sec := GREATEST(2, ROUND(v_outbound_sec * 0.5)::INT);
    v_battle_ends := now() + INTERVAL '3.5 seconds';
    v_return_arrives := v_battle_ends + make_interval(secs => v_return_sec);

    INSERT INTO vertical_game.marches (
        season_id, player_id, squad_id, action_type,
        origin_q, origin_r, target_q, target_r,
        departed_at, battle_ends_at, arrives_at, status, battle_outcome
    ) VALUES (
        v_march.season_id, v_march.player_id, v_march.squad_id, 'RETURN',
        v_march.target_q, v_march.target_r, v_player.home_q, v_player.home_r,
        now(), v_battle_ends, v_return_arrives, 'MARCHING', p_outcome
    );

    UPDATE vertical_game.squads
    SET
        troops_count = v_remaining_troops,
        status = 'MARCHING',
        current_q = v_march.target_q,
        current_r = v_march.target_r,
        updated_at = now()
    WHERE id = v_squad.id;

    RETURN jsonb_build_object(
        'already_resolved', false,
        'report_id', v_report_id,
        'captured', v_captured,
        'city_captured', v_city_captured,
        'remaining_troops', v_remaining_troops,
        'exp_gain', v_exp_gain,
        'return_seconds', v_return_sec,
        'wounded_recovered', v_wounded_recovered,
        'dropped_item_code', v_dropped_item_code
    );
END;
$$;

CREATE OR REPLACE FUNCTION vertical_game.rpc_run_expedition_atomic(
    p_player_id UUID,
    p_seed INT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
DECLARE
    v_player vertical_game.players%ROWTYPE;
    v_season vertical_game.seasons%ROWTYPE;
    v_cooldown_sec INT;
    v_roll INT;
    v_title TEXT;
    v_desc TEXT;
    v_item_idx INT;
    v_dropped_code TEXT := NULL;
    v_dropped_name TEXT := NULL;
    v_dropped_rarity INT := NULL;
    -- 도메인 equipment-catalog.ts 15종 정본 코드와 1:1 일치
    v_item_codes CONSTANT TEXT[] := ARRAY[
        'QINGLONG_BLADE',
        'FANGTIAN_HALBERD',
        'YITIAN_SWORD',
        'ZHANGBA_SPEAR',
        'FEATHER_FAN',
        'RED_HARE',
        'DILU_HORSE',
        'JUEYING_HORSE',
        'ZHAOHUANG_HORSE',
        'WAR_STEED',
        'ART_OF_WAR',
        'TAIPING_SCROLL',
        'MENGDE_BOOK',
        'SIX_STRATEGIES',
        'BASIC_TACTICS'
    ];
    v_item_slots CONSTANT TEXT[] := ARRAY[
        'WEAPON', 'WEAPON', 'WEAPON', 'WEAPON', 'WEAPON',
        'MOUNT',  'MOUNT',  'MOUNT',  'MOUNT',  'MOUNT',
        'BOOK',   'BOOK',   'BOOK',   'BOOK',   'BOOK'
    ];
    v_item_rarities CONSTANT INT[] := ARRAY[
        5, 5, 4, 4, 5,
        5, 5, 4, 4, 3,
        5, 5, 4, 4, 3
    ];
    v_item_names CONSTANT TEXT[] := ARRAY[
        '청룡언월도',
        '방천화극',
        '의천검',
        '장팔사모',
        '백우선',
        '적토마',
        '적로',
        '절영',
        '조황비전',
        '중원 준마',
        '손자병법',
        '태평요술',
        '맹덕신서',
        '육도삼략',
        '병법입문'
    ];
BEGIN
    SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION '군주를 찾을 수 없습니다.'; END IF;
    SELECT * INTO v_season FROM vertical_game.seasons WHERE id = v_player.season_id;

    v_cooldown_sec := CASE WHEN v_season.speed_multiplier >= 5 THEN 180 ELSE 10800 END;
    IF v_player.last_expedition_at IS NOT NULL
       AND EXTRACT(EPOCH FROM (now() - v_player.last_expedition_at)) < v_cooldown_sec THEN
        RAISE EXCEPTION '탐방 사신이 아직 복귀 중입니다 (%초 후 가능)',
            CEIL(v_cooldown_sec - EXTRACT(EPOCH FROM (now() - v_player.last_expedition_at)))::INT;
    END IF;

    v_roll := (ABS(p_seed::BIGINT) % 6)::INT;

    IF v_roll = 0 THEN
        v_item_idx := 1 + (ABS(hashtext(p_player_id::TEXT || ':' || p_seed::TEXT || ':exp0')::BIGINT) % 15)::INT;
        v_dropped_code := v_item_codes[v_item_idx];
        v_dropped_name := v_item_names[v_item_idx];
        v_dropped_rarity := v_item_rarities[v_item_idx];

        INSERT INTO vertical_game.player_equipments (
            season_id, player_id, item_code, slot, rarity, obtained_from
        ) VALUES (
            v_player.season_id, v_player.id, v_dropped_code, v_item_slots[v_item_idx], v_dropped_rarity, 'EXPEDITION'
        );

        v_title := '고대 유적·보물 발굴';
        v_desc := format(
            '낙양 고서점과 유적지에서 %s성 보물 [%s]을(를) 발굴했습니다! 전법점 +240 · 금화 +120',
            v_dropped_rarity, v_dropped_name
        );
        UPDATE vertical_game.players
        SET tactic_points = tactic_points + 240, gold = gold + 120, last_expedition_at = now(), updated_at = now()
        WHERE id = v_player.id;

    ELSIF v_roll = 1 THEN
        v_title := '의용군 합류';
        v_desc := '군주의 명성을 듣고 각지의 장정들이 몰려들었습니다! 예비병 +450명 · 식량 +1,500';
        UPDATE vertical_game.players
        SET reserve_troops = LEAST(max_reserve_troops, reserve_troops + 450),
            food = LEAST(storage_cap, food + 1500), last_expedition_at = now(), updated_at = now()
        WHERE id = v_player.id;

    ELSIF v_roll = 2 THEN
        v_title := '상단의 헌금';
        v_desc := '중원 대상단이 치안 유지의 답례로 황금을 바쳤습니다! 금화 +360';
        UPDATE vertical_game.players
        SET gold = gold + 360, last_expedition_at = now(), updated_at = now()
        WHERE id = v_player.id;

    ELSIF v_roll = 3 THEN
        v_title := '숨겨진 철광·석재 발견';
        v_desc := '산골에서 양질의 광맥을 발견했습니다! 철광 +2,200 · 석재 +2,200';
        UPDATE vertical_game.players
        SET iron = LEAST(storage_cap, iron + 2200),
            stone = LEAST(storage_cap, stone + 2200), last_expedition_at = now(), updated_at = now()
        WHERE id = v_player.id;

    ELSIF v_roll = 4 THEN
        v_title := '중원 대풍년 · 군량 보급';
        v_desc := '관내 농장과 벌목장이 대풍을 맞았습니다! 식량 +2,500 · 목재 +2,500 · 전법점 +150';
        UPDATE vertical_game.players
        SET food = LEAST(storage_cap, food + 2500),
            wood = LEAST(storage_cap, wood + 2500),
            tactic_points = tactic_points + 150, last_expedition_at = now(), updated_at = now()
        WHERE id = v_player.id;

    ELSE
        v_item_idx := 1 + (ABS(hashtext(p_player_id::TEXT || ':' || p_seed::TEXT || ':exp5')::BIGINT) % 15)::INT;
        v_dropped_code := v_item_codes[v_item_idx];
        v_dropped_name := v_item_names[v_item_idx];
        v_dropped_rarity := v_item_rarities[v_item_idx];

        INSERT INTO vertical_game.player_equipments (
            season_id, player_id, item_code, slot, rarity, obtained_from
        ) VALUES (
            v_player.season_id, v_player.id, v_dropped_code, v_item_slots[v_item_idx], v_dropped_rarity, 'EXPEDITION'
        );

        v_title := '천하 명보물 기연!';
        v_desc := format(
            '은둔 명장이 군주의 인덕에 감복해 %s성 보물 [%s]을(를) 바쳤습니다! 금화 +150',
            v_dropped_rarity, v_dropped_name
        );
        UPDATE vertical_game.players
        SET gold = gold + 150, last_expedition_at = now(), updated_at = now()
        WHERE id = v_player.id;
    END IF;

    RETURN jsonb_build_object(
        'title', v_title,
        'description', v_desc,
        'dropped_item_code', v_dropped_code,
        'dropped_item_name', v_dropped_name,
        'dropped_item_rarity', v_dropped_rarity
    );
END;
$$;

REVOKE ALL ON FUNCTION vertical_game.rpc_apply_battle_and_capture(UUID, TEXT, INT, INT, INT, JSONB, TEXT, INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_apply_battle_and_capture(UUID, TEXT, INT, INT, INT, JSONB, TEXT, INT) TO service_role;

REVOKE ALL ON FUNCTION vertical_game.rpc_run_expedition_atomic(UUID, INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_run_expedition_atomic(UUID, INT) TO service_role;
