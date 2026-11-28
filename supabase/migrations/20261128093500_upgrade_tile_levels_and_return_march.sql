-- 1. marches 테이블에 타일 교전 종료 시각 및 전투 결과 컬럼 추가
ALTER TABLE vertical_game.marches
  ADD COLUMN IF NOT EXISTS battle_ends_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS battle_outcome TEXT;

-- 2. 정통 타일형 삼국지 토지 레벨 (Lv.1 ~ Lv.10) 전략적 재분포
WITH calc AS (
  SELECT
    season_id,
    q,
    r,
    terrain,
    GREATEST(1, LEAST(10,
      CASE
        WHEN terrain IN ('FARM', 'FOREST', 'IRON', 'QUARRY') THEN
          CASE
            WHEN (ABS(q - 20) + ABS(r - 20)) <= 6 THEN 7 + ((q * 7 + r * 13) % 4)
            WHEN (ABS(q - 20) + ABS(r - 20)) <= 13 THEN 4 + ((q * 11 + r * 5) % 6)
            WHEN (ABS(q - 20) + ABS(r - 20)) <= 20 THEN 2 + ((q * 5 + r * 17) % 6)
            ELSE 1 + ((q * 3 + r * 11) % 4)
          END
        WHEN terrain = 'PLAIN' THEN 1 + ((q * 5 + r * 7) % 3)
        WHEN terrain = 'PASS' THEN 6 + ((q + r) % 3)
        ELSE resource_level
      END
    )) AS new_level
  FROM vertical_game.hex_tiles
  WHERE terrain NOT IN ('MOUNTAIN', 'RIVER', 'CITY')
)
UPDATE vertical_game.hex_tiles t
SET
  resource_level = c.new_level,
  garrison_power = CASE
    WHEN t.owner_player_id IS NOT NULL THEN GREATEST(120, c.new_level * 140)
    ELSE CASE c.new_level
      WHEN 1 THEN 120
      WHEN 2 THEN 260
      WHEN 3 THEN 520
      WHEN 4 THEN 950
      WHEN 5 THEN 1500
      WHEN 6 THEN 2400
      WHEN 7 THEN 3600
      WHEN 8 THEN 5200
      WHEN 9 THEN 7200
      ELSE 9800
    END
  END
FROM calc c
WHERE t.season_id = c.season_id AND t.q = c.q AND t.r = c.r;

-- 3. 전투 정산 RPC: 3.5초 타일 교전 연출 + 2배속 고속 귀환 행군 자동 생성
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
        'return_seconds', v_return_sec
    );
END;
$$;

-- 4. 귀환 행군 본성 도착 완료 RPC
CREATE OR REPLACE FUNCTION vertical_game.rpc_complete_return_march(p_march_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
DECLARE
    v_march vertical_game.marches%ROWTYPE;
    v_player vertical_game.players%ROWTYPE;
BEGIN
    SELECT * INTO v_march FROM vertical_game.marches WHERE id = p_march_id FOR UPDATE;
    IF NOT FOUND OR v_march.status <> 'MARCHING' OR v_march.action_type <> 'RETURN' THEN
        RETURN jsonb_build_object('already_resolved', true);
    END IF;

    SELECT * INTO v_player FROM vertical_game.players WHERE id = v_march.player_id;

    UPDATE vertical_game.marches
    SET status = 'RESOLVED'
    WHERE id = v_march.id;

    UPDATE vertical_game.squads
    SET
        status = 'IDLE',
        current_q = COALESCE(v_player.home_q, v_march.target_q),
        current_r = COALESCE(v_player.home_r, v_march.target_r),
        updated_at = now()
    WHERE id = v_march.squad_id;

    RETURN jsonb_build_object('already_resolved', false, 'returned', true);
END;
$$;

REVOKE ALL ON FUNCTION vertical_game.rpc_apply_battle_and_capture(UUID, TEXT, INT, INT, INT, JSONB, TEXT, INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_apply_battle_and_capture(UUID, TEXT, INT, INT, INT, JSONB, TEXT, INT) TO service_role;

REVOKE ALL ON FUNCTION vertical_game.rpc_complete_return_march(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_complete_return_march(UUID) TO service_role;
