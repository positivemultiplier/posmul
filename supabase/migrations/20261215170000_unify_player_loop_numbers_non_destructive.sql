-- ============================================================================
-- 비파괴 마이그레이션: 본 엔진 신규 수치 통합 (player-loop-config.ts 단일 기준)
-- 1. 체력 최대 120 -> 100 통일 (DEFAULT 100 + 기존 값 LEAST(stamina, 100))
-- 2. 전력 스케일 1,000 기준 환산 (squads max_troops=1000, hex_tiles garrison_power 정규화)
-- 3. 전투 시간 battle_ends_at 4~8초 -> 20~30초 교체 & 패배 귀환 6초/타일(도로/승리 5초/타일)
-- 주의: DROP/TRUNCATE 등 파괴적 변경 0건, 기존 함수 8파라미터 시그니처 100% 호환 유지
-- ============================================================================

-- 1. player_generals.stamina 최대 100 통일
ALTER TABLE vertical_game.player_generals
    ALTER COLUMN stamina SET DEFAULT 100;

UPDATE vertical_game.player_generals
SET stamina = LEAST(stamina, 100)
WHERE stamina > 100;

-- 2. squads 전력 1,000 스케일 비율 유지 환산 (기존 max_troops 3,000 -> 1,000)
ALTER TABLE vertical_game.squads
    ALTER COLUMN max_troops SET DEFAULT 1000;

UPDATE vertical_game.squads
SET
    troops_count = CASE
        WHEN max_troops > 1000 THEN GREATEST(100, ROUND((troops_count::NUMERIC * 1000.0) / GREATEST(1, max_troops))::INT)
        ELSE LEAST(1000, troops_count)
    END,
    max_troops = 1000,
    updated_at = now()
WHERE max_troops > 1000 OR troops_count > 1000;

-- 3. hex_tiles.garrison_power 1,000 스케일 정규화 (일반 타일 600~1,300, 성채 1,100~1,300 비율 유지)
UPDATE vertical_game.hex_tiles
SET garrison_power = CASE
    WHEN city_id IS NOT NULL THEN LEAST(1300, GREATEST(1000, ROUND(garrison_power::NUMERIC * (1300.0 / 1600.0))::INT))
    WHEN garrison_power > 1300 THEN GREATEST(600, LEAST(1300, ROUND(garrison_power::NUMERIC * (1300.0 / 7200.0))::INT))
    ELSE garrison_power
END
WHERE garrison_power > 1300 OR (city_id IS NOT NULL AND garrison_power > 1300);

-- 4. rpc_apply_battle_and_capture: 전투 시간 20~30초(battle_ends_at) + 패배 귀환 6초/타일 + 승리 귀환 5초/타일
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
    v_garrisoned BOOLEAN := FALSE;
    v_rematch_scheduled BOOLEAN := FALSE;
    v_new_durability INT;
    v_hold_until TIMESTAMPTZ;
    v_exp_gain INT;
    v_return_dist INT := 1;
    v_battle_sec INT := 24;
    v_return_sec INT := 0;
    v_battle_ends TIMESTAMPTZ;
    v_return_arrives TIMESTAMPTZ;
    v_wounded_raw INT := 0;
    v_new_wounded INT := 0;
    v_wounded_recovered INT := 0;
    v_drop_hash BIGINT;
    v_should_drop BOOLEAN := FALSE;
    v_item_idx INT;
    v_dropped_item_code TEXT := NULL;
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

    -- 초반 전멸 방지 및 손실 정산 (전달된 p_attacker_losses 반영)
    v_remaining_troops := GREATEST(1, v_squad.troops_count - GREATEST(0, p_attacker_losses));

    -- 공격 손실의 50% 부상병 회수 (상한: max_reserve_troops * 2)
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

    -- 참전 장수 경험치 및 레벨업 (체력 최대 100 유지)
    v_exp_gain := GREATEST(40, (GREATEST(0, p_defender_losses) / 3) + CASE WHEN p_outcome = 'VICTORY' THEN 120 ELSE 40 END);
    UPDATE vertical_game.player_generals
    SET
        exp = exp + v_exp_gain,
        level = LEAST(50, 1 + ((exp + v_exp_gain) / 250)),
        stamina = LEAST(100, stamina)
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
                        garrison_power = GREATEST(300, LEAST(1300, v_remaining_troops / 2)),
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
                        garrison_power = GREATEST(300, LEAST(1300, v_remaining_troops / 2)),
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
                garrison_power = GREATEST(200, LEAST(1000, COALESCE(v_tile.resource_level, 1) * 100)),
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

    -- 고레벨 자원지(Lv.5+) 35% / 성채 100% 결정론 보물 드랍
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

    -- 현재 행군 완료 처리
    UPDATE vertical_game.marches
    SET status = 'RESOLVED', battle_outcome = p_outcome
    WHERE id = v_march.id;

    -- 전투 시간 20~30초 범위 (기존 4~8초 대체)
    v_battle_sec := GREATEST(20, LEAST(30, 20 + ((COALESCE(v_tile.resource_level, 1) * 2) % 11)));

    -- === 전투 후 3분기 처리 ===
    IF p_outcome = 'DRAW'
       AND v_remaining_troops >= 50
       AND GREATEST(0, p_new_garrison_power) > 0
       AND COALESCE(v_march.rematch_count, 0) < 2 THEN

        v_rematch_scheduled := TRUE;
        v_battle_ends := now() + make_interval(secs => v_battle_sec);

        UPDATE vertical_game.hex_tiles
        SET garrison_power = GREATEST(1, p_new_garrison_power)
        WHERE season_id = v_march.season_id AND q = v_march.target_q AND r = v_march.target_r;

        IF v_tile.city_id IS NOT NULL THEN
            UPDATE vertical_game.cities
            SET garrison_power = GREATEST(1, p_new_garrison_power), updated_at = now()
            WHERE id = v_tile.city_id;
        END IF;

        INSERT INTO vertical_game.marches (
            season_id, player_id, squad_id, action_type,
            origin_q, origin_r, target_q, target_r,
            departed_at, battle_ends_at, arrives_at, status, battle_outcome, rematch_count
        ) VALUES (
            v_march.season_id, v_march.player_id, v_march.squad_id, 'REMATCH',
            v_march.target_q, v_march.target_r, v_march.target_q, v_march.target_r,
            now(), v_battle_ends, v_battle_ends + INTERVAL '5 seconds', 'MARCHING', p_outcome,
            COALESCE(v_march.rematch_count, 0) + 1
        );

        UPDATE vertical_game.squads
        SET
            troops_count = v_remaining_troops,
            status = 'MARCHING',
            current_q = v_march.target_q,
            current_r = v_march.target_r,
            updated_at = now()
        WHERE id = v_squad.id;

    ELSIF v_captured = TRUE AND COALESCE(v_squad.auto_return, TRUE) = FALSE THEN
        v_garrisoned := TRUE;
        v_return_sec := 0;

        UPDATE vertical_game.squads
        SET
            troops_count = v_remaining_troops,
            status = 'GARRISONED',
            current_q = v_march.target_q,
            current_r = v_march.target_r,
            updated_at = now()
        WHERE id = v_squad.id;

    ELSE
        -- 사각 맨해튼 거리 기반 귀환 시간: 패배 귀환 6초/타일, 승리 귀환 5초/타일 (전투 20~30초 후 귀환)
        v_return_dist := GREATEST(1, ABS(v_march.target_q - v_player.home_q) + ABS(v_march.target_r - v_player.home_r));
        v_return_sec := v_return_dist * CASE WHEN p_outcome = 'DEFEAT' THEN 6 ELSE 5 END;
        v_battle_ends := now() + make_interval(secs => v_battle_sec);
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
    END IF;

    RETURN jsonb_build_object(
        'already_resolved', false,
        'report_id', v_report_id,
        'captured', v_captured,
        'city_captured', v_city_captured,
        'garrisoned', v_garrisoned,
        'rematch_scheduled', v_rematch_scheduled,
        'remaining_troops', v_remaining_troops,
        'exp_gain', v_exp_gain,
        'battle_seconds', v_battle_sec,
        'return_seconds', v_return_sec,
        'wounded_recovered', v_wounded_recovered,
        'dropped_item_code', v_dropped_item_code
    );
END;
$$;

REVOKE ALL ON FUNCTION vertical_game.rpc_apply_battle_and_capture(UUID, TEXT, INT, INT, INT, JSONB, TEXT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_apply_battle_and_capture(UUID, TEXT, INT, INT, INT, JSONB, TEXT, INT) TO service_role;
