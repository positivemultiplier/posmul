-- ============================================================================
-- Sprint 1 Wave 1: 부상병(의료) · 사기 · 장수 보물(장비) 시스템 DB 마이그레이션
-- 스키마 격리: vertical_game 전용 (public 절대 금지)
-- 보안 규율: 신규 테이블 RLS ON, 모든 SECURITY DEFINER RPC는
--           SET search_path = vertical_game, public
--           + REVOKE ALL FROM PUBLIC + GRANT EXECUTE TO service_role
-- ============================================================================

-- 1. players 테이블: 부상병(wounded_troops) 컬럼 추가
ALTER TABLE vertical_game.players
  ADD COLUMN IF NOT EXISTS wounded_troops INT NOT NULL DEFAULT 0 CHECK (wounded_troops >= 0);

-- 2. player_generals 테이블: 장수 장비 3슬롯(무기 · 명마 · 병서) 컬럼 추가
ALTER TABLE vertical_game.player_generals
  ADD COLUMN IF NOT EXISTS weapon_code TEXT,
  ADD COLUMN IF NOT EXISTS mount_code TEXT,
  ADD COLUMN IF NOT EXISTS book_code TEXT;

-- 3. player_equipments 신규 테이블 생성 (장수 보물 인벤토리)
CREATE TABLE IF NOT EXISTS vertical_game.player_equipments (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id      UUID NOT NULL REFERENCES vertical_game.seasons(id) ON DELETE CASCADE,
  player_id      UUID NOT NULL REFERENCES vertical_game.players(id) ON DELETE CASCADE,
  item_code      TEXT NOT NULL,
  slot           TEXT NOT NULL CHECK (slot IN ('WEAPON', 'MOUNT', 'BOOK')),
  rarity         INT  NOT NULL CHECK (rarity BETWEEN 3 AND 5),
  equipped_pg_id UUID REFERENCES vertical_game.player_generals(id) ON DELETE SET NULL,
  obtained_from  TEXT NOT NULL DEFAULT 'EXPEDITION',
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 조회·장착 최적화 인덱스
CREATE INDEX IF NOT EXISTS idx_vg_player_equipments_player_slot
  ON vertical_game.player_equipments (player_id, slot);

CREATE INDEX IF NOT EXISTS idx_vg_player_equipments_equipped_pg
  ON vertical_game.player_equipments (equipped_pg_id)
  WHERE equipped_pg_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_vg_player_equipments_season
  ON vertical_game.player_equipments (season_id);

-- 테이블 권한 및 RLS 설정
GRANT SELECT ON vertical_game.player_equipments TO authenticated;
GRANT ALL    ON vertical_game.player_equipments TO service_role;

ALTER TABLE vertical_game.player_equipments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS vg_player_equipments_service_all ON vertical_game.player_equipments;
CREATE POLICY vg_player_equipments_service_all
  ON vertical_game.player_equipments
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS vg_player_equipments_read_own ON vertical_game.player_equipments;
CREATE POLICY vg_player_equipments_read_own
  ON vertical_game.player_equipments
  FOR SELECT
  TO authenticated
  USING (
    player_id IN (
      SELECT p.id
      FROM vertical_game.players p
      WHERE p.user_id = (SELECT auth.uid())
    )
  );

-- 4. 기존 모든 USER 플레이어에게 보물이 아직 없으면 스타터 보물 3종 1회 자동 지급
INSERT INTO vertical_game.player_equipments (
  season_id, player_id, item_code, slot, rarity, obtained_from
)
SELECT
  p.season_id,
  p.id,
  s.item_code,
  s.slot,
  s.rarity,
  'STARTER'
FROM vertical_game.players p
CROSS JOIN (
  VALUES
    ('YITIAN_SWORD',  'WEAPON', 4),
    ('WAR_STEED',     'MOUNT',  3),
    ('BASIC_TACTICS', 'BOOK',   3)
) AS s(item_code, slot, rarity)
WHERE p.faction_type = 'USER'
  AND NOT EXISTS (
    SELECT 1
    FROM vertical_game.player_equipments pe
    WHERE pe.player_id = p.id
  );

-- 5. 전투 정산 RPC 업그레이드 (기존 8개 파라미터 완벽 유지 + 부상병 50% 회수 + 고레벨/성채 보물 드랍)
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
    -- 부상병 회수 변수
    v_wounded_raw INT := 0;
    v_new_wounded INT := 0;
    v_wounded_recovered INT := 0;
    -- 보물 드랍 변수 (15종 카탈로그)
    v_drop_hash BIGINT;
    v_should_drop BOOLEAN := FALSE;
    v_item_idx INT;
    v_dropped_item_code TEXT := NULL;
    v_item_codes CONSTANT TEXT[] := ARRAY[
        'GREEN_DRAGON_BLADE',  -- 1. 청룡언월도 (5성 무기)
        'SKY_PIERCER_HALBERD', -- 2. 방천화극 (5성 무기)
        'YITIAN_SWORD',        -- 3. 의천검 (4성 무기)
        'SERPENT_SPEAR',       -- 4. 장팔사모 (4성 무기)
        'IRON_HALBERD',        -- 5. 정강극 (3성 무기)
        'RED_HARE',            -- 6. 적토마 (5성 명마)
        'HEX_MARK',            -- 7. 적로마 (5성 명마)
        'SHADOW_RUNNER',       -- 8. 절영 (4성 명마)
        'CLAW_YELLOW_FLASH',   -- 9. 조황비전 (4성 명마)
        'WAR_STEED',           -- 10. 준마 (3성 명마)
        'ART_OF_WAR',          -- 11. 손자병법 (5성 병서)
        'WHITE_FEATHER_FAN',   -- 12. 백우선 (5성 병서)
        'TAIPING_SCROLL',      -- 13. 태평요술 (5성 병서)
        'MENGDE_NEW_BOOK',     -- 14. 맹덕신서 (4성 병서)
        'BASIC_TACTICS'        -- 15. 병법 입문서 (3성 병서)
    ];
    v_item_slots CONSTANT TEXT[] := ARRAY[
        'WEAPON', 'WEAPON', 'WEAPON', 'WEAPON', 'WEAPON',
        'MOUNT',  'MOUNT',  'MOUNT',  'MOUNT',  'MOUNT',
        'BOOK',   'BOOK',   'BOOK',   'BOOK',   'BOOK'
    ];
    v_item_rarities CONSTANT INT[] := ARRAY[
        5, 5, 4, 4, 3,
        5, 5, 4, 4, 3,
        5, 5, 5, 4, 3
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

    -- 공격 손실의 50%를 부상병(wounded_troops)으로 자동 회수 (상한: max_reserve_troops * 2)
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

    -- 승리 시 고레벨 자원지(Lv.5+) 35% / 성채(city_id IS NOT NULL) 100% 결정론 보물 드랍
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

    -- 출진 행군 완료 처리
    UPDATE vertical_game.marches
    SET status = 'RESOLVED', battle_outcome = p_outcome
    WHERE id = v_march.id;

    -- 정통 왕복 귀환 행군 자동 생성:
    -- 1) 3.5초간 타일 위 실시간 교전(CLASH) 연출
    -- 2) 이후 본성으로 출진 속도의 2배(소요 시간 50%, 최소 2초)로 고속 귀환!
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

    -- 부대는 교전 & 고속 귀환 완료까지 MARCHING 상태 유지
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

-- 6. 부상병 치료 원자 RPC (식량 1:1 소모 → 예비병 편입)
CREATE OR REPLACE FUNCTION vertical_game.rpc_heal_wounded_atomic(
    p_player_id UUID,
    p_amount INT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
DECLARE
    v_player vertical_game.players%ROWTYPE;
    v_heal INT;
BEGIN
    IF p_amount IS NULL OR p_amount <= 0 THEN
        RAISE EXCEPTION '치료할 부상병 수를 1 이상 입력하세요.';
    END IF;

    SELECT * INTO v_player
    FROM vertical_game.players
    WHERE id = p_player_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION '군주를 찾을 수 없습니다.';
    END IF;

    v_heal := LEAST(
        p_amount,
        v_player.wounded_troops,
        GREATEST(0, v_player.max_reserve_troops - v_player.reserve_troops)
    );

    IF v_heal <= 0 THEN
        RAISE EXCEPTION '치료할 부상병이 없거나 예비병 수용 한도에 도달했습니다.';
    END IF;

    IF v_player.food < v_heal THEN
        RAISE EXCEPTION '부상병 치료에 필요한 식량이 부족합니다. (필요: %, 보유: %)',
            v_heal, FLOOR(v_player.food)::INT;
    END IF;

    UPDATE vertical_game.players
    SET
        food = food - v_heal,
        wounded_troops = wounded_troops - v_heal,
        reserve_troops = reserve_troops + v_heal,
        updated_at = now()
    WHERE id = v_player.id;

    RETURN jsonb_build_object(
        'healed', v_heal,
        'food_spent', v_heal,
        'remaining_wounded', v_player.wounded_troops - v_heal,
        'reserve_troops', v_player.reserve_troops + v_heal
    );
END;
$$;

-- 7. 장수 보물(장비) 장착/해제 원자 RPC
CREATE OR REPLACE FUNCTION vertical_game.rpc_equip_item_atomic(
    p_player_id UUID,
    p_equipment_id UUID,
    p_pg_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
DECLARE
    v_equip vertical_game.player_equipments%ROWTYPE;
    v_target_pg vertical_game.player_generals%ROWTYPE;
BEGIN
    SELECT * INTO v_equip
    FROM vertical_game.player_equipments
    WHERE id = p_equipment_id AND player_id = p_player_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION '보물을 찾을 수 없거나 소유 권한이 없습니다.';
    END IF;

    -- 장착 해제 분기 (p_pg_id IS NULL)
    IF p_pg_id IS NULL THEN
        IF v_equip.equipped_pg_id IS NOT NULL THEN
            UPDATE vertical_game.player_generals
            SET
                weapon_code = CASE WHEN v_equip.slot = 'WEAPON' THEN NULL ELSE weapon_code END,
                mount_code  = CASE WHEN v_equip.slot = 'MOUNT'  THEN NULL ELSE mount_code  END,
                book_code   = CASE WHEN v_equip.slot = 'BOOK'   THEN NULL ELSE book_code   END
            WHERE id = v_equip.equipped_pg_id
              AND player_id = p_player_id;

            UPDATE vertical_game.player_equipments
            SET equipped_pg_id = NULL
            WHERE id = v_equip.id;
        END IF;

        RETURN jsonb_build_object(
            'equipment_id', v_equip.id,
            'item_code', v_equip.item_code,
            'slot', v_equip.slot,
            'equipped_pg_id', NULL,
            'action', 'UNEQUIPPED'
        );
    END IF;

    -- 장착 분기 (p_pg_id IS NOT NULL)
    SELECT * INTO v_target_pg
    FROM vertical_game.player_generals
    WHERE id = p_pg_id AND player_id = p_player_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION '대상 장수를 찾을 수 없거나 소유 권한이 없습니다.';
    END IF;

    -- 1) 이 장비가 다른 장수에게 장착 중이었다면 기존 장수의 해당 슬롯을 NULL로 해제
    IF v_equip.equipped_pg_id IS NOT NULL AND v_equip.equipped_pg_id <> p_pg_id THEN
        UPDATE vertical_game.player_generals
        SET
            weapon_code = CASE WHEN v_equip.slot = 'WEAPON' THEN NULL ELSE weapon_code END,
            mount_code  = CASE WHEN v_equip.slot = 'MOUNT'  THEN NULL ELSE mount_code  END,
            book_code   = CASE WHEN v_equip.slot = 'BOOK'   THEN NULL ELSE book_code   END
        WHERE id = v_equip.equipped_pg_id
          AND player_id = p_player_id;
    END IF;

    -- 2) 대상 장수의 같은 슬롯에 이미 장착된 다른 장비가 있으면 자동 해제
    UPDATE vertical_game.player_equipments
    SET equipped_pg_id = NULL
    WHERE player_id = p_player_id
      AND equipped_pg_id = p_pg_id
      AND slot = v_equip.slot
      AND id <> v_equip.id;

    -- 3) 이 장비를 대상 장수에게 귀속
    UPDATE vertical_game.player_equipments
    SET equipped_pg_id = p_pg_id
    WHERE id = v_equip.id;

    -- 4) 대상 장수 슬롯 컬럼 갱신
    UPDATE vertical_game.player_generals
    SET
        weapon_code = CASE WHEN v_equip.slot = 'WEAPON' THEN v_equip.item_code ELSE weapon_code END,
        mount_code  = CASE WHEN v_equip.slot = 'MOUNT'  THEN v_equip.item_code ELSE mount_code  END,
        book_code   = CASE WHEN v_equip.slot = 'BOOK'   THEN v_equip.item_code ELSE book_code   END
    WHERE id = p_pg_id
      AND player_id = p_player_id;

    RETURN jsonb_build_object(
        'equipment_id', v_equip.id,
        'item_code', v_equip.item_code,
        'slot', v_equip.slot,
        'equipped_pg_id', p_pg_id,
        'action', 'EQUIPPED'
    );
END;
$$;

-- 8. 탐방 RPC 업그레이드: 6갈래 확장 (v_roll = 0, 5에서 15종 보물 실물 지급)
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
    v_item_codes CONSTANT TEXT[] := ARRAY[
        'GREEN_DRAGON_BLADE',
        'SKY_PIERCER_HALBERD',
        'YITIAN_SWORD',
        'SERPENT_SPEAR',
        'IRON_HALBERD',
        'RED_HARE',
        'HEX_MARK',
        'SHADOW_RUNNER',
        'CLAW_YELLOW_FLASH',
        'WAR_STEED',
        'ART_OF_WAR',
        'WHITE_FEATHER_FAN',
        'TAIPING_SCROLL',
        'MENGDE_NEW_BOOK',
        'BASIC_TACTICS'
    ];
    v_item_slots CONSTANT TEXT[] := ARRAY[
        'WEAPON', 'WEAPON', 'WEAPON', 'WEAPON', 'WEAPON',
        'MOUNT',  'MOUNT',  'MOUNT',  'MOUNT',  'MOUNT',
        'BOOK',   'BOOK',   'BOOK',   'BOOK',   'BOOK'
    ];
    v_item_rarities CONSTANT INT[] := ARRAY[
        5, 5, 4, 4, 3,
        5, 5, 4, 4, 3,
        5, 5, 5, 4, 3
    ];
    v_item_names CONSTANT TEXT[] := ARRAY[
        '청룡언월도',
        '방천화극',
        '의천검',
        '장팔사모',
        '정강극',
        '적토마',
        '적로마',
        '절영',
        '조황비전',
        '준마',
        '손자병법',
        '백우선',
        '태평요술',
        '맹덕신서',
        '병법 입문서'
    ];
BEGIN
    SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION '군주를 찾을 수 없습니다.'; END IF;
    SELECT * INTO v_season FROM vertical_game.seasons WHERE id = v_player.season_id;

    -- 테스트 10x 시즌 3분(180초), 정식 시즌 3시간(10800초)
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
        -- v_roll = 5: 천하 명보물 기연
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

-- 9. 모든 SECURITY DEFINER RPC 권한 엄격 잠금 (PUBLIC 박탈 · service_role 전용)
REVOKE ALL ON FUNCTION vertical_game.rpc_apply_battle_and_capture(UUID, TEXT, INT, INT, INT, JSONB, TEXT, INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_apply_battle_and_capture(UUID, TEXT, INT, INT, INT, JSONB, TEXT, INT) TO service_role;

REVOKE ALL ON FUNCTION vertical_game.rpc_heal_wounded_atomic(UUID, INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_heal_wounded_atomic(UUID, INT) TO service_role;

REVOKE ALL ON FUNCTION vertical_game.rpc_equip_item_atomic(UUID, UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_equip_item_atomic(UUID, UUID, UUID) TO service_role;

REVOKE ALL ON FUNCTION vertical_game.rpc_run_expedition_atomic(UUID, INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_run_expedition_atomic(UUID, INT) TO service_role;
