-- ============================================================================
-- Sprint 4 Wave 1: 무승부 연속 전투(REMATCH) · 현지 주둔(GARRISONED) ·
--                 자동 귀환 · 자동 징병/치료/병력보충(QoL)
-- 스키마 격리: vertical_game 전용 (public 절대 금지)
-- 보안 규율: 모든 SECURITY DEFINER RPC는 SET search_path = vertical_game, public
--           + REVOKE ALL FROM PUBLIC + GRANT EXECUTE TO service_role
-- ============================================================================

-- 1. players 테이블: 자동 징병 · 자동 치료 편의 설정 추가
ALTER TABLE vertical_game.players
  ADD COLUMN IF NOT EXISTS auto_recruit BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS auto_heal    BOOLEAN NOT NULL DEFAULT false;

-- 2. squads 테이블: 자동 귀환 · 자동 병력 보충 편의 설정 추가
ALTER TABLE vertical_game.squads
  ADD COLUMN IF NOT EXISTS auto_return BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS auto_refill BOOLEAN NOT NULL DEFAULT true;

-- 3. marches 테이블: 연속 전투 카운트 추가 및 action_type CHECK 제약에 REMATCH 허용
ALTER TABLE vertical_game.marches
  ADD COLUMN IF NOT EXISTS rematch_count INT NOT NULL DEFAULT 0;

ALTER TABLE vertical_game.marches
  DROP CONSTRAINT IF EXISTS chk_march_action;

ALTER TABLE vertical_game.marches
  ADD CONSTRAINT chk_march_action
  CHECK (action_type IN ('OCCUPY', 'SIEGE', 'REINFORCE', 'RETURN', 'REMATCH'));

-- 4. 전투 정산 RPC 업그레이드 (기존 8개 파라미터 완벽 유지 + 무승부 연전 / 현지 주둔 / 고속 귀환 3분기)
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
    v_outbound_sec NUMERIC;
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

    v_remaining_troops := GREATEST(0, v_squad.troops_count - GREATEST(0, p_attacker_losses));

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

    -- 참전 장수 경험치 및 레벨업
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

    -- === 전투 후 3분기 처리 ===
    -- 분기 A: 무승부(DRAW) & 잔여 아군 >= 50 & 잔여 수비 > 0 & 연전 < 2회 -> 자동 연속 전투(REMATCH)
    IF p_outcome = 'DRAW'
       AND v_remaining_troops >= 50
       AND GREATEST(0, p_new_garrison_power) > 0
       AND COALESCE(v_march.rematch_count, 0) < 2 THEN

        v_rematch_scheduled := TRUE;
        v_battle_ends := now() + INTERVAL '3.5 seconds';

        -- 약화된 적군 수비력 유지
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
            now(), v_battle_ends, now() + INTERVAL '7 seconds', 'MARCHING', p_outcome,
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

    -- 분기 B: 점령 승리 & 자동 귀환 OFF -> 현지 주둔(GARRISONED)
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

    -- 분기 C: 그 외(승리+자동귀환 ON / 패배 / 3연전 무승부 종료) -> 3.5초 교전 + 2배속 고속 귀환(RETURN)
    ELSE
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
        'return_seconds', v_return_sec,
        'wounded_recovered', v_wounded_recovered,
        'dropped_item_code', v_dropped_item_code
    );
END;
$$;

-- 5. 귀환 행군 본성 도착 완료 RPC 업그레이드 (자동 치료 · 자동 징병 · 자동 병력 보충)
CREATE OR REPLACE FUNCTION vertical_game.rpc_complete_return_march(p_march_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
DECLARE
    v_march vertical_game.marches%ROWTYPE;
    v_player vertical_game.players%ROWTYPE;
    v_squad vertical_game.squads%ROWTYPE;
    v_food NUMERIC;
    v_wood NUMERIC;
    v_iron NUMERIC;
    v_wounded INT;
    v_reserve INT;
    v_troops INT;
    v_auto_healed INT := 0;
    v_auto_recruited INT := 0;
    v_auto_refilled INT := 0;
BEGIN
    SELECT * INTO v_march FROM vertical_game.marches WHERE id = p_march_id FOR UPDATE;
    IF NOT FOUND OR v_march.status <> 'MARCHING' OR v_march.action_type <> 'RETURN' THEN
        RETURN jsonb_build_object('already_resolved', true);
    END IF;

    SELECT * INTO v_player FROM vertical_game.players WHERE id = v_march.player_id FOR UPDATE;
    SELECT * INTO v_squad  FROM vertical_game.squads  WHERE id = v_march.squad_id  FOR UPDATE;

    UPDATE vertical_game.marches
    SET status = 'RESOLVED'
    WHERE id = v_march.id;

    v_food    := v_player.food;
    v_wood    := v_player.wood;
    v_iron    := v_player.iron;
    v_wounded := v_player.wounded_troops;
    v_reserve := v_player.reserve_troops;
    v_troops  := v_squad.troops_count;

    -- 1) 자동 치료 (auto_heal = TRUE, 식량 1:1 소모)
    IF COALESCE(v_player.auto_heal, FALSE) AND v_wounded > 0 THEN
        v_auto_healed := LEAST(
            v_wounded,
            GREATEST(0, v_player.max_reserve_troops - v_reserve),
            GREATEST(0, FLOOR(v_food)::INT)
        );
        IF v_auto_healed > 0 THEN
            v_food    := v_food - v_auto_healed;
            v_wounded := v_wounded - v_auto_healed;
            v_reserve := v_reserve + v_auto_healed;
        END IF;
    END IF;

    -- 2) 자동 징병 (auto_recruit = TRUE, 각 자원 최소 500 보존, 최대 500명, 1명당 식량2·목재1·철광1)
    IF COALESCE(v_player.auto_recruit, FALSE) AND v_reserve < v_player.max_reserve_troops THEN
        v_auto_recruited := LEAST(
            500,
            GREATEST(0, v_player.max_reserve_troops - v_reserve),
            GREATEST(0, FLOOR((v_food - 500) / 2)::INT),
            GREATEST(0, FLOOR(v_wood - 500)::INT),
            GREATEST(0, FLOOR(v_iron - 500)::INT)
        );
        IF v_auto_recruited > 0 THEN
            v_food    := v_food - (v_auto_recruited * 2);
            v_wood    := v_wood - v_auto_recruited;
            v_iron    := v_iron - v_auto_recruited;
            v_reserve := v_reserve + v_auto_recruited;
        END IF;
    END IF;

    -- 3) 자동 병력 보충 (auto_refill = TRUE, 예비병에서 부대 최대 병력까지 풀충전)
    IF COALESCE(v_squad.auto_refill, TRUE) AND v_troops < v_squad.max_troops AND v_reserve > 0 THEN
        v_auto_refilled := LEAST(
            GREATEST(0, v_squad.max_troops - v_troops),
            v_reserve
        );
        IF v_auto_refilled > 0 THEN
            v_troops  := v_troops + v_auto_refilled;
            v_reserve := v_reserve - v_auto_refilled;
        END IF;
    END IF;

    IF v_auto_healed > 0 OR v_auto_recruited > 0 OR v_auto_refilled > 0 THEN
        UPDATE vertical_game.players
        SET
            food = v_food,
            wood = v_wood,
            iron = v_iron,
            wounded_troops = v_wounded,
            reserve_troops = v_reserve,
            updated_at = now()
        WHERE id = v_player.id;
    END IF;

    UPDATE vertical_game.squads
    SET
        status = 'IDLE',
        troops_count = v_troops,
        current_q = COALESCE(v_player.home_q, v_march.target_q),
        current_r = COALESCE(v_player.home_r, v_march.target_r),
        updated_at = now()
    WHERE id = v_squad.id;

    RETURN jsonb_build_object(
        'already_resolved', false,
        'returned', true,
        'auto_healed', v_auto_healed,
        'auto_recruited', v_auto_recruited,
        'auto_refilled', v_auto_refilled
    );
END;
$$;

-- 6. 현지 주둔 / 연전 대치 부대 즉시 철수 원자 RPC
CREATE OR REPLACE FUNCTION vertical_game.rpc_recall_squad_atomic(
    p_player_id UUID,
    p_squad_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
DECLARE
    v_player vertical_game.players%ROWTYPE;
    v_squad vertical_game.squads%ROWTYPE;
    v_has_rematch BOOLEAN := FALSE;
    v_dist INT;
    v_return_sec INT;
BEGIN
    SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION '군주를 찾을 수 없습니다.'; END IF;

    SELECT * INTO v_squad
    FROM vertical_game.squads
    WHERE id = p_squad_id AND player_id = p_player_id
    FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION '부대를 찾을 수 없습니다.'; END IF;

    SELECT EXISTS (
        SELECT 1
        FROM vertical_game.marches m
        WHERE m.squad_id = v_squad.id
          AND m.status = 'MARCHING'
          AND m.action_type = 'REMATCH'
    ) INTO v_has_rematch;

    IF v_squad.status <> 'GARRISONED' AND NOT v_has_rematch THEN
        RAISE EXCEPTION '현지 주둔 중이거나 연속 전투 대치 중인 부대만 철수할 수 있습니다.';
    END IF;

    -- 진행 중인 REMATCH 행군 취소
    IF v_has_rematch THEN
        UPDATE vertical_game.marches
        SET status = 'CANCELLED'
        WHERE squad_id = v_squad.id
          AND status = 'MARCHING'
          AND action_type = 'REMATCH';
    END IF;

    -- 이미 본성 좌표에 있으면 즉시 IDLE 전환
    IF v_squad.current_q = v_player.home_q AND v_squad.current_r = v_player.home_r THEN
        UPDATE vertical_game.squads
        SET status = 'IDLE', updated_at = now()
        WHERE id = v_squad.id;

        RETURN jsonb_build_object(
            'recalled', true,
            'immediate_idle', true,
            'return_seconds', 0
        );
    END IF;

    -- 현재 위치 -> 본성으로 2배속 고속 귀환 행군 생성
    v_dist := (
        ABS(v_squad.current_q - v_player.home_q)
        + ABS(v_squad.current_r - v_player.home_r)
        + ABS((v_squad.current_q + v_squad.current_r) - (v_player.home_q + v_player.home_r))
    ) / 2;
    v_return_sec := GREATEST(2, v_dist * 2);

    INSERT INTO vertical_game.marches (
        season_id, player_id, squad_id, action_type,
        origin_q, origin_r, target_q, target_r,
        departed_at, battle_ends_at, arrives_at, status
    ) VALUES (
        v_player.season_id, v_player.id, v_squad.id, 'RETURN',
        v_squad.current_q, v_squad.current_r, v_player.home_q, v_player.home_r,
        now(), now(), now() + make_interval(secs => v_return_sec), 'MARCHING'
    );

    UPDATE vertical_game.squads
    SET status = 'MARCHING', updated_at = now()
    WHERE id = v_squad.id;

    RETURN jsonb_build_object(
        'recalled', true,
        'immediate_idle', false,
        'return_seconds', v_return_sec
    );
END;
$$;

-- 7. 편의 자동화(QoL) 설정 저장 + 즉시 1회 실행 원자 RPC
CREATE OR REPLACE FUNCTION vertical_game.rpc_update_qol_settings_atomic(
    p_player_id UUID,
    p_auto_recruit BOOLEAN,
    p_auto_heal BOOLEAN,
    p_squad_id UUID DEFAULT NULL,
    p_auto_return BOOLEAN DEFAULT NULL,
    p_auto_refill BOOLEAN DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
DECLARE
    v_player vertical_game.players%ROWTYPE;
    v_squad vertical_game.squads%ROWTYPE;
    v_new_auto_recruit BOOLEAN;
    v_new_auto_heal BOOLEAN;
    v_food NUMERIC;
    v_wood NUMERIC;
    v_iron NUMERIC;
    v_wounded INT;
    v_reserve INT;
    v_auto_healed INT := 0;
    v_auto_recruited INT := 0;
    v_auto_refilled INT := 0;
    v_add INT := 0;
BEGIN
    SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION '군주를 찾을 수 없습니다.'; END IF;

    v_new_auto_recruit := COALESCE(p_auto_recruit, v_player.auto_recruit);
    v_new_auto_heal    := COALESCE(p_auto_heal,    v_player.auto_heal);

    IF p_squad_id IS NOT NULL THEN
        UPDATE vertical_game.squads
        SET
            auto_return = COALESCE(p_auto_return, auto_return),
            auto_refill = COALESCE(p_auto_refill, auto_refill),
            updated_at = now()
        WHERE id = p_squad_id
          AND player_id = p_player_id;
        IF NOT FOUND THEN RAISE EXCEPTION '대상 부대를 찾을 수 없습니다.'; END IF;
    END IF;

    v_food    := v_player.food;
    v_wood    := v_player.wood;
    v_iron    := v_player.iron;
    v_wounded := v_player.wounded_troops;
    v_reserve := v_player.reserve_troops;

    -- 자동 치료 ON 시 즉시 1회 수행
    IF v_new_auto_heal AND v_wounded > 0 THEN
        v_auto_healed := LEAST(
            v_wounded,
            GREATEST(0, v_player.max_reserve_troops - v_reserve),
            GREATEST(0, FLOOR(v_food)::INT)
        );
        IF v_auto_healed > 0 THEN
            v_food    := v_food - v_auto_healed;
            v_wounded := v_wounded - v_auto_healed;
            v_reserve := v_reserve + v_auto_healed;
        END IF;
    END IF;

    -- 자동 징병 ON 시 즉시 1회 수행 (자원 각 500 보존, 최대 500명)
    IF v_new_auto_recruit AND v_reserve < v_player.max_reserve_troops THEN
        v_auto_recruited := LEAST(
            500,
            GREATEST(0, v_player.max_reserve_troops - v_reserve),
            GREATEST(0, FLOOR((v_food - 500) / 2)::INT),
            GREATEST(0, FLOOR(v_wood - 500)::INT),
            GREATEST(0, FLOOR(v_iron - 500)::INT)
        );
        IF v_auto_recruited > 0 THEN
            v_food    := v_food - (v_auto_recruited * 2);
            v_wood    := v_wood - v_auto_recruited;
            v_iron    := v_iron - v_auto_recruited;
            v_reserve := v_reserve + v_auto_recruited;
        END IF;
    END IF;

    -- 자동화 ON 또는 부대 자동 보충 ON 시 본성 대기(IDLE) 부대 즉시 병력 보충
    IF (v_new_auto_heal OR v_new_auto_recruit OR COALESCE(p_auto_refill, FALSE)) AND v_reserve > 0 THEN
        FOR v_squad IN
            SELECT *
            FROM vertical_game.squads
            WHERE player_id = p_player_id
              AND status = 'IDLE'
              AND auto_refill = TRUE
              AND troops_count < max_troops
            ORDER BY slot_index
            FOR UPDATE
        LOOP
            EXIT WHEN v_reserve <= 0;
            v_add := LEAST(GREATEST(0, v_squad.max_troops - v_squad.troops_count), v_reserve);
            IF v_add > 0 THEN
                UPDATE vertical_game.squads
                SET troops_count = troops_count + v_add, updated_at = now()
                WHERE id = v_squad.id;
                v_reserve := v_reserve - v_add;
                v_auto_refilled := v_auto_refilled + v_add;
            END IF;
        END LOOP;
    END IF;

    UPDATE vertical_game.players
    SET
        auto_recruit = v_new_auto_recruit,
        auto_heal = v_new_auto_heal,
        food = v_food,
        wood = v_wood,
        iron = v_iron,
        wounded_troops = v_wounded,
        reserve_troops = v_reserve,
        updated_at = now()
    WHERE id = v_player.id;

    RETURN jsonb_build_object(
        'auto_recruit', v_new_auto_recruit,
        'auto_heal', v_new_auto_heal,
        'auto_healed', v_auto_healed,
        'auto_recruited', v_auto_recruited,
        'auto_refilled', v_auto_refilled
    );
END;
$$;

-- 8. 모든 SECURITY DEFINER RPC 권한 엄격 잠금 (PUBLIC 박탈 · service_role 전용)
REVOKE ALL ON FUNCTION vertical_game.rpc_apply_battle_and_capture(UUID, TEXT, INT, INT, INT, JSONB, TEXT, INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_apply_battle_and_capture(UUID, TEXT, INT, INT, INT, JSONB, TEXT, INT) TO service_role;

REVOKE ALL ON FUNCTION vertical_game.rpc_complete_return_march(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_complete_return_march(UUID) TO service_role;

REVOKE ALL ON FUNCTION vertical_game.rpc_recall_squad_atomic(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_recall_squad_atomic(UUID, UUID) TO service_role;

REVOKE ALL ON FUNCTION vertical_game.rpc_update_qol_settings_atomic(UUID, BOOLEAN, BOOLEAN, UUID, BOOLEAN, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_update_qol_settings_atomic(UUID, BOOLEAN, BOOLEAN, UUID, BOOLEAN, BOOLEAN) TO service_role;
