-- ============================================================================
-- Sprint 5: 정찰 · 6대 내정관 위임 · 일일 징세 · 장수 각성/전법 연성 ·
--           연맹 기술/법령 · 야전 축성물 3종(막사/화살탑/거마책) · 좌표 북마크
-- 스키마 격리: vertical_game 전용
-- ============================================================================

-- 1. players 컬럼 확장
ALTER TABLE vertical_game.players
  ADD COLUMN IF NOT EXISTS officers JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS daily_tax_count INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_tax_date TEXT,
  ADD COLUMN IF NOT EXISTS scouted_tiles JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS bookmarks JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 2. player_generals 컬럼 확장 (각성 · 전법 연성 레벨)
ALTER TABLE vertical_game.player_generals
  ADD COLUMN IF NOT EXISTS is_awakened BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS tactic_level INT NOT NULL DEFAULT 1;

-- 3. alliances 컬럼 확장 (연맹 법령 · 연맹 기술 4종 레벨/경험치)
ALTER TABLE vertical_game.alliances
  ADD COLUMN IF NOT EXISTS notice TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS tech_levels JSONB NOT NULL DEFAULT '{"production":0,"march_speed":0,"siege":0,"territory":0}'::jsonb,
  ADD COLUMN IF NOT EXISTS tech_exp JSONB NOT NULL DEFAULT '{"production":0,"march_speed":0,"siege":0,"territory":0}'::jsonb;

-- 4. hex_tiles.building_type 제약 확장 (WATCHTOWER, BARRICADE 허용)
DO $$
DECLARE
  v_con TEXT;
BEGIN
  FOR v_con IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'vertical_game.hex_tiles'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%building_type%'
  LOOP
    EXECUTE format('ALTER TABLE vertical_game.hex_tiles DROP CONSTRAINT IF EXISTS %I', v_con);
  END LOOP;
END $$;

ALTER TABLE vertical_game.hex_tiles
  ADD CONSTRAINT chk_hex_tile_building_type
  CHECK (building_type IN ('NONE', 'FORT', 'TUNTIAN', 'WATCHTOWER', 'BARRICADE'));

-- 5. rpc_tile_action_atomic 확장 (BUILD_WATCHTOWER, BUILD_BARRICADE 추가)
CREATE OR REPLACE FUNCTION vertical_game.rpc_tile_action_atomic(
    p_player_id UUID,
    p_q INT,
    p_r INT,
    p_action TEXT,
    p_squad_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
DECLARE
    v_player vertical_game.players%ROWTYPE;
    v_tile vertical_game.hex_tiles%ROWTYPE;
    v_squad vertical_game.squads%ROWTYPE;
    v_exp_gain INT := 0;
    v_troop_loss INT := 0;
    v_harvest INT := 0;
    v_res_label TEXT := '식량';
BEGIN
    SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION '군주 정보를 찾을 수 없습니다.'; END IF;

    SELECT * INTO v_tile FROM vertical_game.hex_tiles
        WHERE season_id = v_player.season_id AND q = p_q AND r = p_r FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION '타일을 찾을 수 없습니다.'; END IF;

    IF v_tile.owner_player_id <> v_player.id THEN
        RAISE EXCEPTION '본인이 점령한 영토에서만 실행할 수 있습니다.';
    END IF;

    IF p_action = 'SWEEP' THEN
        IF p_squad_id IS NULL THEN RAISE EXCEPTION '소탕할 부대를 선택하세요.'; END IF;
        SELECT * INTO v_squad FROM vertical_game.squads WHERE id = p_squad_id AND player_id = v_player.id FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION '부대를 찾을 수 없습니다.'; END IF;
        IF v_squad.status NOT IN ('IDLE', 'GARRISONED') THEN RAISE EXCEPTION '행군 중인 부대는 소탕할 수 없습니다.'; END IF;
        IF v_squad.troops_count < 150 THEN RAISE EXCEPTION '소탕하려면 최소 150명 이상의 병력이 필요합니다.'; END IF;

        v_exp_gain := GREATEST(120, v_tile.resource_level * 180) * CASE WHEN v_player.policy_code = 'EXPEDITION' THEN 125 ELSE 100 END / 100;
        v_troop_loss := LEAST(v_squad.troops_count - 50, GREATEST(15, v_tile.resource_level * 18));

        UPDATE vertical_game.player_generals
        SET exp = exp + v_exp_gain,
            level = LEAST(50, 1 + ((exp + v_exp_gain) / 250))
        WHERE id IN (v_squad.commander_pg_id, v_squad.vice1_pg_id, v_squad.vice2_pg_id);

        UPDATE vertical_game.squads
        SET troops_count = GREATEST(50, troops_count - v_troop_loss), updated_at = now()
        WHERE id = v_squad.id;

        UPDATE vertical_game.players
        SET tactic_points = tactic_points + (v_tile.resource_level * 15), updated_at = now()
        WHERE id = v_player.id;

        RETURN jsonb_build_object(
            'action', 'SWEEP', 'exp_gain', v_exp_gain, 'troop_loss', v_troop_loss,
            'tactic_points_gain', v_tile.resource_level * 15,
            'summary', format('Lv.%s 토지 소탕 완료! 장수 EXP +%s · 전법점 +%s (손실 %s명)', v_tile.resource_level, v_exp_gain, v_tile.resource_level * 15, v_troop_loss)
        );

    ELSIF p_action = 'TUNTIAN' THEN
        IF v_player.gold < 40 THEN RAISE EXCEPTION '둔전 집행에 금화 40이 필요합니다.'; END IF;
        v_harvest := GREATEST(600, v_tile.resource_level * 850) * CASE WHEN v_player.policy_code = 'FARM_ARMY' THEN 120 ELSE 100 END / 100;

        UPDATE vertical_game.players
        SET gold = gold - 40,
            food  = LEAST(storage_cap, food  + CASE WHEN v_tile.resource_type = 'FOOD'  OR v_tile.resource_type IS NULL THEN v_harvest ELSE 0 END),
            wood  = LEAST(storage_cap, wood  + CASE WHEN v_tile.resource_type = 'WOOD'  THEN v_harvest ELSE 0 END),
            iron  = LEAST(storage_cap, iron  + CASE WHEN v_tile.resource_type = 'IRON'  THEN v_harvest ELSE 0 END),
            stone = LEAST(storage_cap, stone + CASE WHEN v_tile.resource_type = 'STONE' THEN v_harvest ELSE 0 END),
            updated_at = now()
        WHERE id = v_player.id;

        UPDATE vertical_game.hex_tiles
        SET building_type = CASE WHEN building_type IN ('FORT', 'WATCHTOWER', 'BARRICADE') THEN building_type ELSE 'TUNTIAN' END,
            building_built_at = now()
        WHERE season_id = v_player.season_id AND q = p_q AND r = p_r;

        v_res_label := CASE v_tile.resource_type
            WHEN 'WOOD' THEN '목재' WHEN 'IRON' THEN '철광' WHEN 'STONE' THEN '석재' ELSE '식량' END;

        RETURN jsonb_build_object(
            'action', 'TUNTIAN', 'harvest', v_harvest,
            'summary', format('Lv.%s 둔전 대풍년! %s +%s 즉시 수확 (금화 -40)', v_tile.resource_level, v_res_label, v_harvest)
        );

    ELSIF p_action = 'BUILD_FORT' THEN
        IF v_tile.building_type = 'FORT' THEN RAISE EXCEPTION '이미 전진 막사가 건설되어 있습니다.'; END IF;
        IF v_player.wood < 600 OR v_player.stone < 800 OR v_player.iron < 400 THEN
            RAISE EXCEPTION '전진 막사 건설 비용 부족 (목재 600 · 석재 800 · 철광 400 필요)';
        END IF;
        UPDATE vertical_game.players
        SET wood = wood - 600, stone = stone - 800, iron = iron - 400, updated_at = now()
        WHERE id = v_player.id;
        UPDATE vertical_game.hex_tiles
        SET building_type = 'FORT', garrison_power = GREATEST(garrison_power, 600) + 600, building_built_at = now()
        WHERE season_id = v_player.season_id AND q = p_q AND r = p_r;
        RETURN jsonb_build_object('action', 'BUILD_FORT', 'summary', format('(%s,%s) 전진 막사 완공! 수비력 +600 · 사기 100%% 전초 보급 활성화', p_q, p_r));

    ELSIF p_action = 'BUILD_WATCHTOWER' THEN
        IF v_tile.building_type = 'WATCHTOWER' THEN RAISE EXCEPTION '이미 화살탑이 건설되어 있습니다.'; END IF;
        IF v_player.wood < 500 OR v_player.stone < 500 THEN
            RAISE EXCEPTION '화살탑 건설 비용 부족 (목재 500 · 석재 500 필요)';
        END IF;
        UPDATE vertical_game.players
        SET wood = wood - 500, stone = stone - 500, updated_at = now()
        WHERE id = v_player.id;
        UPDATE vertical_game.hex_tiles
        SET building_type = 'WATCHTOWER', garrison_power = GREATEST(garrison_power, 400) + 450, building_built_at = now()
        WHERE season_id = v_player.season_id AND q = p_q AND r = p_r;
        RETURN jsonb_build_object('action', 'BUILD_WATCHTOWER', 'summary', format('(%s,%s) 화살탑 완공! 인접 1칸 전투 시 선제 화살 지원(+12%% 피해) 활성화', p_q, p_r));

    ELSIF p_action = 'BUILD_BARRICADE' THEN
        IF v_tile.building_type = 'BARRICADE' THEN RAISE EXCEPTION '이미 거마책이 건설되어 있습니다.'; END IF;
        IF v_player.wood < 400 OR v_player.iron < 300 THEN
            RAISE EXCEPTION '거마책 건설 비용 부족 (목재 400 · 철광 300 필요)';
        END IF;
        UPDATE vertical_game.players
        SET wood = wood - 400, iron = iron - 300, updated_at = now()
        WHERE id = v_player.id;
        UPDATE vertical_game.hex_tiles
        SET building_type = 'BARRICADE', garrison_power = GREATEST(garrison_power, 500) + 900, building_built_at = now()
        WHERE season_id = v_player.season_id AND q = p_q AND r = p_r;
        RETURN jsonb_build_object('action', 'BUILD_BARRICADE', 'summary', format('(%s,%s) 거마책 요새화 완공! 타일 수비력 +900 · 방어력 +35%%', p_q, p_r));

    ELSE
        RAISE EXCEPTION '알 수 없는 타일 행동입니다: %', p_action;
    END IF;
END;
$$;

-- 6. 정찰(Scout) RPC
CREATE OR REPLACE FUNCTION vertical_game.rpc_scout_tile_atomic(
    p_player_id UUID,
    p_q INT,
    p_r INT,
    p_scout_json JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
DECLARE
    v_player vertical_game.players%ROWTYPE;
    v_key TEXT := format('%s,%s', p_q, p_r);
BEGIN
    SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION '군주 정보를 찾을 수 없습니다.'; END IF;
    IF v_player.food < 50 THEN RAISE EXCEPTION '정찰 파견에 식량 50이 필요합니다.'; END IF;

    UPDATE vertical_game.players
    SET food = food - 50,
        scouted_tiles = COALESCE(scouted_tiles, '{}'::jsonb) || jsonb_build_object(v_key, p_scout_json),
        updated_at = now()
    WHERE id = v_player.id;

    RETURN jsonb_build_object('ok', true, 'key', v_key);
END;
$$;

-- 7. 일일 세금 징수(징세) RPC
CREATE OR REPLACE FUNCTION vertical_game.rpc_collect_tax_atomic(
    p_player_id UUID,
    p_gold_reward INT,
    p_today_str TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
DECLARE
    v_player vertical_game.players%ROWTYPE;
    v_cur_count INT := 0;
BEGIN
    SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION '군주 정보를 찾을 수 없습니다.'; END IF;

    IF v_player.last_tax_date = p_today_str THEN
        v_cur_count := COALESCE(v_player.daily_tax_count, 0);
    ELSE
        v_cur_count := 0;
    END IF;

    IF v_cur_count >= 3 THEN
        RAISE EXCEPTION '오늘의 세금 징수(3/3회)를 모두 완료했습니다.';
    END IF;

    UPDATE vertical_game.players
    SET gold = LEAST(storage_cap, gold + GREATEST(50, p_gold_reward)),
        daily_tax_count = v_cur_count + 1,
        last_tax_date = p_today_str,
        updated_at = now()
    WHERE id = v_player.id;

    RETURN jsonb_build_object(
        'gold_gained', GREATEST(50, p_gold_reward),
        'daily_tax_count', v_cur_count + 1
    );
END;
$$;

-- 8. 6대 내정관 위임 RPC
CREATE OR REPLACE FUNCTION vertical_game.rpc_assign_officer_atomic(
    p_player_id UUID,
    p_role TEXT,
    p_pg_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
DECLARE
    v_player vertical_game.players%ROWTYPE;
    v_officers JSONB;
    v_k TEXT;
BEGIN
    IF p_role NOT IN ('FOOD', 'WOOD', 'IRON', 'STONE', 'RECRUIT', 'TAX') THEN
        RAISE EXCEPTION '유효하지 않은 관직입니다: %', p_role;
    END IF;

    SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION '군주 정보를 찾을 수 없습니다.'; END IF;

    v_officers := COALESCE(v_player.officers, '{}'::jsonb);

    IF p_pg_id IS NOT NULL THEN
        IF NOT EXISTS (SELECT 1 FROM vertical_game.player_generals WHERE id = p_pg_id AND player_id = v_player.id) THEN
            RAISE EXCEPTION '보유하지 않은 장수입니다.';
        END IF;
        FOR v_k IN SELECT jsonb_object_keys(v_officers) LOOP
            IF v_officers ->> v_k = p_pg_id::text THEN
                v_officers := v_officers - v_k;
            END IF;
        END LOOP;
        v_officers := v_officers || jsonb_build_object(p_role, p_pg_id::text);
    ELSE
        v_officers := v_officers - p_role;
    END IF;

    UPDATE vertical_game.players
    SET officers = v_officers, updated_at = now()
    WHERE id = v_player.id;

    RETURN jsonb_build_object('officers', v_officers);
END;
$$;

-- 9. 장수 각성 & 전법 연성 강화 RPC
CREATE OR REPLACE FUNCTION vertical_game.rpc_awaken_or_upgrade_tactic_atomic(
    p_player_id UUID,
    p_pg_id UUID,
    p_mode TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
DECLARE
    v_player vertical_game.players%ROWTYPE;
    v_pg vertical_game.player_generals%ROWTYPE;
    v_tp_cost INT := 0;
BEGIN
    SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION '군주 정보를 찾을 수 없습니다.'; END IF;

    SELECT * INTO v_pg FROM vertical_game.player_generals WHERE id = p_pg_id AND player_id = v_player.id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION '보유 장수를 찾을 수 없습니다.'; END IF;

    IF p_mode = 'AWAKEN' THEN
        IF COALESCE(v_pg.is_awakened, false) THEN RAISE EXCEPTION '이미 각성 완료된 장수입니다.'; END IF;
        IF v_pg.level < 5 THEN RAISE EXCEPTION '장수 각성은 Lv.5 이상부터 가능합니다. (소탕·전투로 경험치 획득)'; END IF;
        IF v_player.gold < 1000 OR v_player.tactic_points < 200 THEN
            RAISE EXCEPTION '각성 비용 부족 (금화 1,000 · 전법점 200 필요)';
        END IF;

        UPDATE vertical_game.players
        SET gold = gold - 1000, tactic_points = tactic_points - 200, updated_at = now()
        WHERE id = v_player.id;

        UPDATE vertical_game.player_generals
        SET is_awakened = true,
            bonus_might = COALESCE(bonus_might, 0) + 5,
            bonus_intellect = COALESCE(bonus_intellect, 0) + 5,
            bonus_leadership = COALESCE(bonus_leadership, 0) + 5,
            bonus_speed = COALESCE(bonus_speed, 0) + 5
        WHERE id = v_pg.id;

        RETURN jsonb_build_object('mode', 'AWAKEN', 'summary', '장수 각성 완료! 전 능력치 +5 및 각성 전투 보너스(+12%)가 활성화되었습니다!');

    ELSIF p_mode = 'UPGRADE_TACTIC' THEN
        IF COALESCE(v_pg.tactic_level, 1) >= 10 THEN RAISE EXCEPTION '이미 전법 최대 레벨(Lv.10)입니다.'; END IF;
        v_tp_cost := COALESCE(v_pg.tactic_level, 1) * 120;
        IF v_player.tactic_points < v_tp_cost THEN
            RAISE EXCEPTION '전법점이 부족합니다. (필요: %)', v_tp_cost;
        END IF;

        UPDATE vertical_game.players
        SET tactic_points = tactic_points - v_tp_cost, updated_at = now()
        WHERE id = v_player.id;

        UPDATE vertical_game.player_generals
        SET tactic_level = COALESCE(tactic_level, 1) + 1
        WHERE id = v_pg.id;

        RETURN jsonb_build_object(
            'mode', 'UPGRADE_TACTIC',
            'new_level', COALESCE(v_pg.tactic_level, 1) + 1,
            'summary', format('전법 연성 Lv.%s 달성! 발동률 및 위력이 대폭 강화되었습니다.', COALESCE(v_pg.tactic_level, 1) + 1)
        );
    ELSE
        RAISE EXCEPTION '알 수 없는 강화 모드입니다: %', p_mode;
    END IF;
END;
$$;

-- 10. 연맹 기술 기부 RPC
CREATE OR REPLACE FUNCTION vertical_game.rpc_donate_alliance_tech_atomic(
    p_player_id UUID,
    p_tech_key TEXT,
    p_resource_type TEXT,
    p_amount INT DEFAULT 1000
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
DECLARE
    v_player vertical_game.players%ROWTYPE;
    v_alliance vertical_game.alliances%ROWTYPE;
    v_cur_lv INT := 0;
    v_cur_exp INT := 0;
    v_need_exp INT := 1500;
    v_new_lv INT := 0;
    v_new_exp INT := 0;
    v_safe_amt INT := GREATEST(500, LEAST(5000, COALESCE(p_amount, 1000)));
    v_leveled_up BOOLEAN := false;
BEGIN
    IF p_tech_key NOT IN ('production', 'march_speed', 'siege', 'territory') THEN
        RAISE EXCEPTION '유효하지 않은 연맹 기술입니다.';
    END IF;
    IF p_resource_type NOT IN ('FOOD', 'WOOD', 'IRON', 'STONE') THEN
        RAISE EXCEPTION '유효하지 않은 기부 자원입니다.';
    END IF;

    SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id FOR UPDATE;
    IF NOT FOUND OR v_player.alliance_id IS NULL THEN RAISE EXCEPTION '연맹에 소속된 군주만 기술 기부가 가능합니다.'; END IF;

    SELECT * INTO v_alliance FROM vertical_game.alliances WHERE id = v_player.alliance_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION '연맹 정보를 찾을 수 없습니다.'; END IF;

    v_cur_lv := COALESCE((v_alliance.tech_levels ->> p_tech_key)::int, 0);
    IF v_cur_lv >= 5 THEN RAISE EXCEPTION '이미 최대 레벨(Lv.5)에 도달한 연맹 기술입니다.'; END IF;

    IF (p_resource_type = 'FOOD' AND v_player.food < v_safe_amt)
       OR (p_resource_type = 'WOOD' AND v_player.wood < v_safe_amt)
       OR (p_resource_type = 'IRON' AND v_player.iron < v_safe_amt)
       OR (p_resource_type = 'STONE' AND v_player.stone < v_safe_amt) THEN
        RAISE EXCEPTION '기부할 자원이 부족합니다. (필요: %)', v_safe_amt;
    END IF;

    UPDATE vertical_game.players
    SET food  = food  - CASE WHEN p_resource_type = 'FOOD'  THEN v_safe_amt ELSE 0 END,
        wood  = wood  - CASE WHEN p_resource_type = 'WOOD'  THEN v_safe_amt ELSE 0 END,
        iron  = iron  - CASE WHEN p_resource_type = 'IRON'  THEN v_safe_amt ELSE 0 END,
        stone = stone - CASE WHEN p_resource_type = 'STONE' THEN v_safe_amt ELSE 0 END,
        tactic_points = tactic_points + 40,
        updated_at = now()
    WHERE id = v_player.id;

    v_cur_exp := COALESCE((v_alliance.tech_exp ->> p_tech_key)::int, 0) + v_safe_amt;
    v_need_exp := 1500 * (v_cur_lv + 1);
    v_new_lv := v_cur_lv;
    v_new_exp := v_cur_exp;

    IF v_new_exp >= v_need_exp AND v_new_lv < 5 THEN
        v_new_lv := v_new_lv + 1;
        v_new_exp := v_new_exp - v_need_exp;
        v_leveled_up := true;
    END IF;

    UPDATE vertical_game.alliances
    SET tech_levels = COALESCE(tech_levels, '{}'::jsonb) || jsonb_build_object(p_tech_key, v_new_lv),
        tech_exp    = COALESCE(tech_exp, '{}'::jsonb)    || jsonb_build_object(p_tech_key, v_new_exp)
    WHERE id = v_alliance.id;

    IF v_leveled_up AND p_tech_key = 'territory' THEN
        UPDATE vertical_game.players
        SET fame_max_tiles = fame_max_tiles + 2, updated_at = now()
        WHERE alliance_id = v_alliance.id;
    END IF;

    RETURN jsonb_build_object(
        'tech_key', p_tech_key,
        'new_level', v_new_lv,
        'leveled_up', v_leveled_up,
        'summary', CASE WHEN v_leveled_up
            THEN format('연맹 기술 레벨업! Lv.%s 달성 (보답 전법점 +40)', v_new_lv)
            ELSE format('연맹 기술에 자원 %s 기부 완료! (보답 전법점 +40)', v_safe_amt)
        END
    );
END;
$$;

-- 11. 연맹 법령(공지) 수정 RPC
CREATE OR REPLACE FUNCTION vertical_game.rpc_update_alliance_notice_atomic(
    p_player_id UUID,
    p_notice TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
DECLARE
    v_player vertical_game.players%ROWTYPE;
    v_alliance vertical_game.alliances%ROWTYPE;
BEGIN
    SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id;
    IF NOT FOUND OR v_player.alliance_id IS NULL THEN RAISE EXCEPTION '연맹에 가입되어 있지 않습니다.'; END IF;

    SELECT * INTO v_alliance FROM vertical_game.alliances WHERE id = v_player.alliance_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION '연맹을 찾을 수 없습니다.'; END IF;
    IF v_alliance.leader_player_id <> v_player.id THEN
        RAISE EXCEPTION '연맹 맹주만 연맹 법령을 공포할 수 있습니다.';
    END IF;

    UPDATE vertical_game.alliances
    SET notice = left(trim(COALESCE(p_notice, '')), 200)
    WHERE id = v_alliance.id;

    RETURN jsonb_build_object('ok', true);
END;
$$;

-- 12. 전략 좌표 북마크 저장 RPC
CREATE OR REPLACE FUNCTION vertical_game.rpc_save_bookmarks_atomic(
    p_player_id UUID,
    p_bookmarks_json JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
BEGIN
    IF jsonb_typeof(p_bookmarks_json) <> 'array' OR jsonb_array_length(p_bookmarks_json) > 12 THEN
        RAISE EXCEPTION '좌표 북마크는 최대 12개까지 저장할 수 있습니다.';
    END IF;

    UPDATE vertical_game.players
    SET bookmarks = p_bookmarks_json, updated_at = now()
    WHERE id = p_player_id;

    RETURN jsonb_build_object('ok', true);
END;
$$;

-- 13. 보안 권한 최소화
REVOKE ALL ON FUNCTION vertical_game.rpc_tile_action_atomic(UUID, INT, INT, TEXT, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_tile_action_atomic(UUID, INT, INT, TEXT, UUID) TO service_role;

REVOKE ALL ON FUNCTION vertical_game.rpc_scout_tile_atomic(UUID, INT, INT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_scout_tile_atomic(UUID, INT, INT, JSONB) TO service_role;

REVOKE ALL ON FUNCTION vertical_game.rpc_collect_tax_atomic(UUID, INT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_collect_tax_atomic(UUID, INT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION vertical_game.rpc_assign_officer_atomic(UUID, TEXT, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_assign_officer_atomic(UUID, TEXT, UUID) TO service_role;

REVOKE ALL ON FUNCTION vertical_game.rpc_awaken_or_upgrade_tactic_atomic(UUID, UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_awaken_or_upgrade_tactic_atomic(UUID, UUID, TEXT) TO service_role;

REVOKE ALL ON FUNCTION vertical_game.rpc_donate_alliance_tech_atomic(UUID, TEXT, TEXT, INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_donate_alliance_tech_atomic(UUID, TEXT, TEXT, INT) TO service_role;

REVOKE ALL ON FUNCTION vertical_game.rpc_update_alliance_notice_atomic(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_update_alliance_notice_atomic(UUID, TEXT) TO service_role;

REVOKE ALL ON FUNCTION vertical_game.rpc_save_bookmarks_atomic(UUID, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_save_bookmarks_atomic(UUID, JSONB) TO service_role;
