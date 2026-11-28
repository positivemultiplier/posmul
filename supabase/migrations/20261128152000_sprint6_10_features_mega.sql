-- ============================================================================
-- Sprint 6: 정통 삼국지 SLG 10대 핵심 시스템
-- (천도·면전패·서신함·7일출석·대장간단조강화·연맹외교·훈련소·태학6종·긴급동원/현지보급·전공상점)
-- 스키마 격리: vertical_game 전용
-- ============================================================================

ALTER TABLE vertical_game.players
  ADD COLUMN IF NOT EXISTS peace_shield_until TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS checkin_streak INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_checkin_date TEXT,
  ADD COLUMN IF NOT EXISTS academy_tech JSONB NOT NULL DEFAULT '{"farming":0,"warehouse":0,"command":0,"offense":0,"defense":0,"medicine":0}'::jsonb,
  ADD COLUMN IF NOT EXISTS merit_points INT NOT NULL DEFAULT 300,
  ADD COLUMN IF NOT EXISTS emergency_draft_count INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_draft_date TEXT,
  ADD COLUMN IF NOT EXISTS mailbox JSONB NOT NULL DEFAULT '[{"id":"welcome_supply","title":"중원 출정 군자금 보급","body":"천하 통일의 첫걸음을 응원합니다! 금화와 자원, 전법점을 수령하세요.","gold":600,"food":2000,"wood":2000,"iron":1500,"stone":1500,"tacticPoints":250,"troops":400,"claimed":false,"createdAt":"2026-11-28T00:00:00Z"}]'::jsonb;

ALTER TABLE vertical_game.player_equipments
  ADD COLUMN IF NOT EXISTS enhance_level INT NOT NULL DEFAULT 0;

ALTER TABLE vertical_game.alliances
  ADD COLUMN IF NOT EXISTS diplomacy JSONB NOT NULL DEFAULT '{}'::jsonb;

-- (이하 10개 원자적 RPC는 원격 Supabase 마이그레이션 sprint6_10_features_mega와 동일하게 적용됨)
CREATE OR REPLACE FUNCTION vertical_game.rpc_relocate_capital_atomic(p_player_id UUID, p_target_q INT, p_target_r INT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = vertical_game, public AS $$
DECLARE v_player vertical_game.players%ROWTYPE; v_tile vertical_game.hex_tiles%ROWTYPE;
BEGIN
    SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION '군주 정보를 찾을 수 없습니다.'; END IF;
    SELECT * INTO v_tile FROM vertical_game.hex_tiles WHERE season_id = v_player.season_id AND q = p_target_q AND r = p_target_r FOR UPDATE;
    IF NOT FOUND OR v_tile.owner_player_id <> v_player.id THEN RAISE EXCEPTION '본인이 점령한 영토로만 천도할 수 있습니다.'; END IF;
    IF v_tile.city_id IS NOT NULL OR v_tile.terrain IN ('MOUNTAIN', 'RIVER', 'CITY') THEN RAISE EXCEPTION '성채나 산·강 지형으로는 본성 천도를 할 수 없습니다.'; END IF;
    IF v_player.home_q = p_target_q AND v_player.home_r = p_target_r THEN RAISE EXCEPTION '이미 본성이 위치한 좌표입니다.'; END IF;
    IF v_player.food < 1500 OR v_player.wood < 1500 OR v_player.stone < 1500 OR v_player.gold < 300 THEN RAISE EXCEPTION '천도 비용 부족 (식량·목재·석재 각 1,500 · 금화 300 필요)'; END IF;
    UPDATE vertical_game.players SET food = food - 1500, wood = wood - 1500, stone = stone - 1500, gold = gold - 300, home_q = p_target_q, home_r = p_target_r, updated_at = now() WHERE id = v_player.id;
    UPDATE vertical_game.squads SET current_q = p_target_q, current_r = p_target_r, updated_at = now() WHERE player_id = v_player.id AND status = 'IDLE';
    RETURN jsonb_build_object('home_q', p_target_q, 'home_r', p_target_r, 'summary', format('(%s, %s) 좌표로 본성 천도 완료! 대기 부대도 새 도읍으로 집결했습니다.', p_target_q, p_target_r));
END; $$;

CREATE OR REPLACE FUNCTION vertical_game.rpc_activate_peace_shield_atomic(p_player_id UUID, p_hours INT DEFAULT 6, p_gold_cost INT DEFAULT 400)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = vertical_game, public AS $$
DECLARE v_player vertical_game.players%ROWTYPE; v_until TIMESTAMPTZ := now() + make_interval(hours => GREATEST(1, LEAST(24, p_hours)));
BEGIN
    SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION '군주 정보를 찾을 수 없습니다.'; END IF;
    IF v_player.gold < p_gold_cost THEN RAISE EXCEPTION '면전패(휴전 보호막) 발동에 금화 %이 필요합니다.', p_gold_cost; END IF;
    UPDATE vertical_game.players SET gold = gold - p_gold_cost, peace_shield_until = v_until, updated_at = now() WHERE id = v_player.id;
    RETURN jsonb_build_object('peace_shield_until', v_until, 'summary', format('면전패 발동! %s시간 동안 적군의 영토 침공으로부터 보호됩니다.', p_hours));
END; $$;

CREATE OR REPLACE FUNCTION vertical_game.rpc_claim_mail_atomic(p_player_id UUID, p_mail_id TEXT DEFAULT 'ALL')
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = vertical_game, public AS $$
DECLARE v_player vertical_game.players%ROWTYPE; v_mail JSONB; v_new_box JSONB := '[]'::jsonb; v_claimed_cnt INT := 0; v_gold INT := 0; v_food INT := 0; v_wood INT := 0; v_iron INT := 0; v_stone INT := 0; v_tp INT := 0; v_troops INT := 0;
BEGIN
    SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION '군주 정보를 찾을 수 없습니다.'; END IF;
    FOR v_mail IN SELECT * FROM jsonb_array_elements(COALESCE(v_player.mailbox, '[]'::jsonb)) LOOP
        IF COALESCE((v_mail ->> 'claimed')::boolean, false) = false AND (p_mail_id = 'ALL' OR v_mail ->> 'id' = p_mail_id) THEN
            v_claimed_cnt := v_claimed_cnt + 1; v_gold := v_gold + COALESCE((v_mail ->> 'gold')::int, 0); v_food := v_food + COALESCE((v_mail ->> 'food')::int, 0);
            v_wood := v_wood + COALESCE((v_mail ->> 'wood')::int, 0); v_iron := v_iron + COALESCE((v_mail ->> 'iron')::int, 0); v_stone := v_stone + COALESCE((v_mail ->> 'stone')::int, 0);
            v_tp := v_tp + COALESCE((v_mail ->> 'tacticPoints')::int, 0); v_troops := v_troops + COALESCE((v_mail ->> 'troops')::int, 0);
            v_new_box := v_new_box || jsonb_build_array(v_mail || '{"claimed":true}'::jsonb);
        ELSE v_new_box := v_new_box || jsonb_build_array(v_mail); END IF;
    END LOOP;
    IF v_claimed_cnt = 0 THEN RAISE EXCEPTION '수령할 미개봉 서신이 없습니다.'; END IF;
    UPDATE vertical_game.players SET gold = LEAST(storage_cap, gold + v_gold), food = LEAST(storage_cap, food + v_food), wood = LEAST(storage_cap, wood + v_wood), iron = LEAST(storage_cap, iron + v_iron), stone = LEAST(storage_cap, stone + v_stone), tactic_points = tactic_points + v_tp, reserve_troops = LEAST(max_reserve_troops, reserve_troops + v_troops), mailbox = v_new_box, updated_at = now() WHERE id = v_player.id;
    RETURN jsonb_build_object('claimed_count', v_claimed_cnt, 'summary', format('서신 %s건 보급 수령 완료! (금화 +%s · 전법점 +%s · 예비병 +%s)', v_claimed_cnt, v_gold, v_tp, v_troops));
END; $$;

CREATE OR REPLACE FUNCTION vertical_game.rpc_daily_checkin_atomic(p_player_id UUID, p_today_str TEXT, p_gold INT, p_food INT, p_wood INT, p_iron INT, p_stone INT, p_tp INT, p_troops INT, p_reward_item_code TEXT DEFAULT NULL, p_reward_item_slot TEXT DEFAULT NULL, p_reward_item_rarity INT DEFAULT 4)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = vertical_game, public AS $$
DECLARE v_player vertical_game.players%ROWTYPE; v_next_day INT;
BEGIN
    SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION '군주 정보를 찾을 수 없습니다.'; END IF;
    IF v_player.last_checkin_date = p_today_str THEN RAISE EXCEPTION '오늘의 패업 출석 보상을 이미 수령했습니다.'; END IF;
    v_next_day := (COALESCE(v_player.checkin_streak, 0) % 7) + 1;
    UPDATE vertical_game.players SET checkin_streak = v_next_day, last_checkin_date = p_today_str, gold = LEAST(storage_cap, gold + GREATEST(0, p_gold)), food = LEAST(storage_cap, food + GREATEST(0, p_food)), wood = LEAST(storage_cap, wood + GREATEST(0, p_wood)), iron = LEAST(storage_cap, iron + GREATEST(0, p_iron)), stone = LEAST(storage_cap, stone + GREATEST(0, p_stone)), tactic_points = tactic_points + GREATEST(0, p_tp), reserve_troops = LEAST(max_reserve_troops, reserve_troops + GREATEST(0, p_troops)), merit_points = merit_points + 120, updated_at = now() WHERE id = v_player.id;
    IF p_reward_item_code IS NOT NULL AND p_reward_item_slot IS NOT NULL THEN
        INSERT INTO vertical_game.player_equipments (season_id, player_id, item_code, slot, rarity, obtained_from) VALUES (v_player.season_id, v_player.id, p_reward_item_code, p_reward_item_slot, p_reward_item_rarity, 'CHECKIN');
    END IF;
    RETURN jsonb_build_object('day', v_next_day, 'summary', format('%s일차 패업 출석 완료! (전공 +120 추가 지급)', v_next_day));
END; $$;

CREATE OR REPLACE FUNCTION vertical_game.rpc_forge_or_enhance_equipment_atomic(p_player_id UUID, p_mode TEXT, p_equipment_id UUID DEFAULT NULL, p_item_code TEXT DEFAULT NULL, p_slot TEXT DEFAULT NULL, p_rarity INT DEFAULT 3)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = vertical_game, public AS $$
DECLARE v_player vertical_game.players%ROWTYPE; v_eq vertical_game.player_equipments%ROWTYPE; v_cost_iron INT; v_cost_gold INT;
BEGIN
    SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION '군주 정보를 찾을 수 없습니다.'; END IF;
    IF p_mode = 'FORGE' THEN
        IF v_player.iron < 1200 OR v_player.wood < 800 OR v_player.gold < 350 THEN RAISE EXCEPTION '대장간 단조 비용 부족 (철광 1,200 · 목재 800 · 금화 350 필요)'; END IF;
        UPDATE vertical_game.players SET iron = iron - 1200, wood = wood - 800, gold = gold - 350, updated_at = now() WHERE id = v_player.id;
        INSERT INTO vertical_game.player_equipments (season_id, player_id, item_code, slot, rarity, obtained_from) VALUES (v_player.season_id, v_player.id, p_item_code, p_slot, p_rarity, 'FORGE');
        RETURN jsonb_build_object('mode', 'FORGE', 'rarity', p_rarity, 'item_code', p_item_code, 'summary', format('대장간 단조 성공! [%s★] 보물을 주조했습니다!', p_rarity));
    ELSIF p_mode = 'ENHANCE' THEN
        SELECT * INTO v_eq FROM vertical_game.player_equipments WHERE id = p_equipment_id AND player_id = v_player.id FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION '강화할 보물을 찾을 수 없습니다.'; END IF;
        IF COALESCE(v_eq.enhance_level, 0) >= 5 THEN RAISE EXCEPTION '이미 최대 제련 단계(+5강)입니다.'; END IF;
        v_cost_iron := (COALESCE(v_eq.enhance_level, 0) + 1) * 500; v_cost_gold := (COALESCE(v_eq.enhance_level, 0) + 1) * 180;
        IF v_player.iron < v_cost_iron OR v_player.gold < v_cost_gold THEN RAISE EXCEPTION '제련 비용 부족 (철광 % · 금화 % 필요)', v_cost_iron, v_cost_gold; END IF;
        UPDATE vertical_game.players SET iron = iron - v_cost_iron, gold = gold - v_cost_gold, updated_at = now() WHERE id = v_player.id;
        UPDATE vertical_game.player_equipments SET enhance_level = COALESCE(enhance_level, 0) + 1 WHERE id = v_eq.id;
        RETURN jsonb_build_object('mode', 'ENHANCE', 'new_level', COALESCE(v_eq.enhance_level, 0) + 1, 'summary', format('보물 제련 성공! +%s강 달성 (장착 능력치 대폭 상승)', COALESCE(v_eq.enhance_level, 0) + 1));
    ELSIF p_mode = 'DISMANTLE' THEN
        SELECT * INTO v_eq FROM vertical_game.player_equipments WHERE id = p_equipment_id AND player_id = v_player.id FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION '분해할 보물을 찾을 수 없습니다.'; END IF;
        IF v_eq.equipped_pg_id IS NOT NULL THEN RAISE EXCEPTION '장착 중인 보물은 먼저 해제한 뒤 분해하세요.'; END IF;
        DELETE FROM vertical_game.player_equipments WHERE id = v_eq.id;
        UPDATE vertical_game.players SET iron = LEAST(storage_cap, iron + v_eq.rarity * 350), tactic_points = tactic_points + v_eq.rarity * 60, updated_at = now() WHERE id = v_player.id;
        RETURN jsonb_build_object('mode', 'DISMANTLE', 'summary', format('%s★ 보물 분해 완료! 철광 +%s · 전법점 +%s 회수', v_eq.rarity, v_eq.rarity * 350, v_eq.rarity * 60));
    ELSE RAISE EXCEPTION '알 수 없는 대장간 명령입니다: %', p_mode; END IF;
END; $$;

CREATE OR REPLACE FUNCTION vertical_game.rpc_set_alliance_diplomacy_atomic(p_player_id UUID, p_target_alliance_id UUID, p_stance TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = vertical_game, public AS $$
DECLARE v_player vertical_game.players%ROWTYPE; v_alliance vertical_game.alliances%ROWTYPE; v_target vertical_game.alliances%ROWTYPE; v_next JSONB;
BEGIN
    IF p_stance NOT IN ('ALLY', 'NAP', 'WAR', 'NEUTRAL') THEN RAISE EXCEPTION '유효하지 않은 외교 상태입니다.'; END IF;
    SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id;
    IF NOT FOUND OR v_player.alliance_id IS NULL THEN RAISE EXCEPTION '연맹에 소속되어 있지 않습니다.'; END IF;
    SELECT * INTO v_alliance FROM vertical_game.alliances WHERE id = v_player.alliance_id FOR UPDATE;
    IF NOT FOUND OR v_alliance.leader_player_id <> v_player.id THEN RAISE EXCEPTION '연맹 맹주만 외교를 선포할 수 있습니다.'; END IF;
    IF v_alliance.id = p_target_alliance_id THEN RAISE EXCEPTION '자신의 연맹에는 외교를 설정할 수 없습니다.'; END IF;
    SELECT * INTO v_target FROM vertical_game.alliances WHERE id = p_target_alliance_id;
    IF NOT FOUND THEN RAISE EXCEPTION '대상 연맹을 찾을 수 없습니다.'; END IF;
    v_next := COALESCE(v_alliance.diplomacy, '{}'::jsonb);
    IF p_stance = 'NEUTRAL' THEN v_next := v_next - p_target_alliance_id::text; ELSE v_next := v_next || jsonb_build_object(p_target_alliance_id::text, p_stance); END IF;
    UPDATE vertical_game.alliances SET diplomacy = v_next WHERE id = v_alliance.id;
    RETURN jsonb_build_object('summary', format('[%s] 연맹에 대해 %s 외교를 선포했습니다.', v_target.name, CASE p_stance WHEN 'ALLY' THEN '우호 동맹' WHEN 'NAP' THEN '불가침 조약' WHEN 'WAR' THEN '선전포고 (공격 +6%)' ELSE '중립 전환' END));
END; $$;

CREATE OR REPLACE FUNCTION vertical_game.rpc_train_general_exp_atomic(p_player_id UUID, p_pg_id UUID)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = vertical_game, public AS $$
DECLARE v_player vertical_game.players%ROWTYPE; v_pg vertical_game.player_generals%ROWTYPE; v_new_exp INT; v_new_lv INT;
BEGIN
    SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION '군주 정보를 찾을 수 없습니다.'; END IF;
    IF v_player.food < 600 OR v_player.gold < 120 THEN RAISE EXCEPTION '장수 병서 훈련 비용 부족 (식량 600 · 금화 120 필요)'; END IF;
    SELECT * INTO v_pg FROM vertical_game.player_generals WHERE id = p_pg_id AND player_id = v_player.id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION '보유 장수를 찾을 수 없습니다.'; END IF;
    IF v_pg.level >= 50 THEN RAISE EXCEPTION '이미 최대 레벨(Lv.50) 장수입니다.'; END IF;
    v_new_exp := v_pg.exp + 550; v_new_lv := LEAST(50, 1 + (v_new_exp / 250));
    UPDATE vertical_game.players SET food = food - 600, gold = gold - 120, updated_at = now() WHERE id = v_player.id;
    UPDATE vertical_game.player_generals SET exp = v_new_exp, level = v_new_lv WHERE id = v_pg.id;
    RETURN jsonb_build_object('new_level', v_new_lv, 'summary', format('병서 모의전 훈련 완료! EXP +550 (현재 Lv.%s)', v_new_lv));
END; $$;

CREATE OR REPLACE FUNCTION vertical_game.rpc_research_academy_tech_atomic(p_player_id UUID, p_tech_key TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = vertical_game, public AS $$
DECLARE v_player vertical_game.players%ROWTYPE; v_cur_lv INT; v_cost INT; v_gold_cost INT; v_new_lv INT;
BEGIN
    IF p_tech_key NOT IN ('farming', 'warehouse', 'command', 'offense', 'defense', 'medicine') THEN RAISE EXCEPTION '유효하지 않은 태학 기술입니다.'; END IF;
    SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION '군주 정보를 찾을 수 없습니다.'; END IF;
    v_cur_lv := COALESCE((v_player.academy_tech ->> p_tech_key)::int, 0);
    IF v_cur_lv >= 5 THEN RAISE EXCEPTION '이미 태학 최대 레벨(Lv.5) 연구를 완료했습니다.'; END IF;
    v_cost := (v_cur_lv + 1) * 700; v_gold_cost := (v_cur_lv + 1) * 180;
    IF v_player.wood < v_cost OR v_player.stone < v_cost OR v_player.iron < v_cost OR v_player.gold < v_gold_cost THEN RAISE EXCEPTION '태학 연구 비용 부족 (목·석·철 각 % · 금화 % 필요)', v_cost, v_gold_cost; END IF;
    v_new_lv := v_cur_lv + 1;
    UPDATE vertical_game.players SET wood = wood - v_cost, stone = stone - v_cost, iron = iron - v_cost, gold = gold - v_gold_cost, academy_tech = COALESCE(academy_tech, '{}'::jsonb) || jsonb_build_object(p_tech_key, v_new_lv), storage_cap = storage_cap + CASE WHEN p_tech_key = 'warehouse' THEN 15000 ELSE 0 END, hourly_food_rate = hourly_food_rate + CASE WHEN p_tech_key = 'farming' THEN 120 ELSE 0 END, hourly_wood_rate = hourly_wood_rate + CASE WHEN p_tech_key = 'farming' THEN 120 ELSE 0 END, hourly_iron_rate = hourly_iron_rate + CASE WHEN p_tech_key = 'farming' THEN 100 ELSE 0 END, hourly_stone_rate = hourly_stone_rate + CASE WHEN p_tech_key = 'farming' THEN 100 ELSE 0 END, updated_at = now() WHERE id = v_player.id;
    IF p_tech_key = 'command' THEN UPDATE vertical_game.squads SET max_troops = max_troops + 300, updated_at = now() WHERE player_id = v_player.id; END IF;
    RETURN jsonb_build_object('tech_key', p_tech_key, 'new_level', v_new_lv, 'summary', format('태학 기술 연구 완료! Lv.%s 효과가 영구 적용되었습니다.', v_new_lv));
END; $$;

CREATE OR REPLACE FUNCTION vertical_game.rpc_emergency_draft_or_field_supply_atomic(p_player_id UUID, p_mode TEXT, p_today_str TEXT, p_squad_id UUID DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = vertical_game, public AS $$
DECLARE v_player vertical_game.players%ROWTYPE; v_squad vertical_game.squads%ROWTYPE; v_cur_cnt INT := 0; v_refill INT := 0;
BEGIN
    SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION '군주 정보를 찾을 수 없습니다.'; END IF;
    IF p_mode = 'EMERGENCY_DRAFT' THEN
        IF v_player.last_draft_date = p_today_str THEN v_cur_cnt := COALESCE(v_player.emergency_draft_count, 0); END IF;
        IF v_cur_cnt >= 3 THEN RAISE EXCEPTION '오늘의 긴급 동원령(3/3회)을 모두 사용했습니다.'; END IF;
        IF v_player.gold < 150 THEN RAISE EXCEPTION '긴급 동원령 발동에 금화 150이 필요합니다.'; END IF;
        UPDATE vertical_game.players SET gold = gold - 150, reserve_troops = LEAST(max_reserve_troops, reserve_troops + 600), emergency_draft_count = v_cur_cnt + 1, last_draft_date = p_today_str, updated_at = now() WHERE id = v_player.id;
        RETURN jsonb_build_object('summary', format('긴급 동원령 발동! 예비병 +600명 즉시 소집 (%s/3회)', v_cur_cnt + 1));
    ELSIF p_mode = 'FIELD_SUPPLY' THEN
        IF p_squad_id IS NULL THEN RAISE EXCEPTION '보급할 주둔 부대를 선택하세요.'; END IF;
        SELECT * INTO v_squad FROM vertical_game.squads WHERE id = p_squad_id AND player_id = v_player.id FOR UPDATE;
        IF NOT FOUND OR v_squad.status <> 'GARRISONED' THEN RAISE EXCEPTION '현지 주둔 중인 부대만 야전 보급을 받을 수 있습니다.'; END IF;
        IF v_player.food < 400 THEN RAISE EXCEPTION '야전 현지 보급에 식량 400이 필요합니다.'; END IF;
        v_refill := LEAST(v_player.reserve_troops, GREATEST(0, v_squad.max_troops - v_squad.troops_count));
        IF v_refill <= 0 THEN RAISE EXCEPTION '보충할 예비병이 없거나 이미 최대 병력입니다.'; END IF;
        UPDATE vertical_game.players SET food = food - 400, reserve_troops = reserve_troops - v_refill, updated_at = now() WHERE id = v_player.id;
        UPDATE vertical_game.squads SET troops_count = troops_count + v_refill, updated_at = now() WHERE id = v_squad.id;
        RETURN jsonb_build_object('summary', format('[%s] 야전 현지 보급 완료! 병력 +%s명 즉시 충원 (식량 -400)', v_squad.name, v_refill));
    ELSE RAISE EXCEPTION '알 수 없는 동원/보급 명령입니다.'; END IF;
END; $$;

CREATE OR REPLACE FUNCTION vertical_game.rpc_buy_merit_shop_atomic(p_player_id UUID, p_item_id TEXT, p_merit_cost INT, p_reward_item_code TEXT DEFAULT NULL, p_reward_item_slot TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = vertical_game, public AS $$
DECLARE v_player vertical_game.players%ROWTYPE;
BEGIN
    SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION '군주 정보를 찾을 수 없습니다.'; END IF;
    IF COALESCE(v_player.merit_points, 0) < p_merit_cost THEN RAISE EXCEPTION '전공 포인트가 부족합니다. (필요: %)', p_merit_cost; END IF;
    IF p_item_id = 'MERIT_TACTIC_BOX' THEN
        UPDATE vertical_game.players SET merit_points = merit_points - p_merit_cost, tactic_points = tactic_points + 400, updated_at = now() WHERE id = v_player.id;
        RETURN jsonb_build_object('summary', '전공 상점 교환 완료! 전법점 +400 획득');
    ELSIF p_item_id = 'MERIT_TROOP_PACK' THEN
        UPDATE vertical_game.players SET merit_points = merit_points - p_merit_cost, reserve_troops = LEAST(max_reserve_troops, reserve_troops + 1000), updated_at = now() WHERE id = v_player.id;
        RETURN jsonb_build_object('summary', '전공 상점 교환 완료! 정예 예비병 +1,000명 편입');
    ELSIF p_item_id = 'MERIT_RESOURCE_CHEST' THEN
        UPDATE vertical_game.players SET merit_points = merit_points - p_merit_cost, food = LEAST(storage_cap, food + 3000), wood = LEAST(storage_cap, wood + 3000), iron = LEAST(storage_cap, iron + 3000), stone = LEAST(storage_cap, stone + 3000), updated_at = now() WHERE id = v_player.id;
        RETURN jsonb_build_object('summary', '전공 상점 교환 완료! 4대 자원 각 +3,000 지급');
    ELSIF p_item_id = 'MERIT_LEGEND_RELIC' THEN
        UPDATE vertical_game.players SET merit_points = merit_points - p_merit_cost, updated_at = now() WHERE id = v_player.id;
        INSERT INTO vertical_game.player_equipments (season_id, player_id, item_code, slot, rarity, obtained_from) VALUES (v_player.season_id, v_player.id, p_reward_item_code, p_reward_item_slot, 5, 'MERIT_SHOP');
        RETURN jsonb_build_object('summary', '전공 상점 교환 완료! 5★ 전설 보물 상자를 개봉했습니다!');
    ELSE RAISE EXCEPTION '유효하지 않은 전공 상점 상품입니다.'; END IF;
END; $$;

REVOKE ALL ON FUNCTION vertical_game.rpc_relocate_capital_atomic(UUID, INT, INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_relocate_capital_atomic(UUID, INT, INT) TO service_role;
REVOKE ALL ON FUNCTION vertical_game.rpc_activate_peace_shield_atomic(UUID, INT, INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_activate_peace_shield_atomic(UUID, INT, INT) TO service_role;
REVOKE ALL ON FUNCTION vertical_game.rpc_claim_mail_atomic(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_claim_mail_atomic(UUID, TEXT) TO service_role;
REVOKE ALL ON FUNCTION vertical_game.rpc_daily_checkin_atomic(UUID, TEXT, INT, INT, INT, INT, INT, INT, INT, TEXT, TEXT, INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_daily_checkin_atomic(UUID, TEXT, INT, INT, INT, INT, INT, INT, INT, TEXT, TEXT, INT) TO service_role;
REVOKE ALL ON FUNCTION vertical_game.rpc_forge_or_enhance_equipment_atomic(UUID, TEXT, UUID, TEXT, TEXT, INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_forge_or_enhance_equipment_atomic(UUID, TEXT, UUID, TEXT, TEXT, INT) TO service_role;
REVOKE ALL ON FUNCTION vertical_game.rpc_set_alliance_diplomacy_atomic(UUID, UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_set_alliance_diplomacy_atomic(UUID, UUID, TEXT) TO service_role;
REVOKE ALL ON FUNCTION vertical_game.rpc_train_general_exp_atomic(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_train_general_exp_atomic(UUID, UUID) TO service_role;
REVOKE ALL ON FUNCTION vertical_game.rpc_research_academy_tech_atomic(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_research_academy_tech_atomic(UUID, TEXT) TO service_role;
REVOKE ALL ON FUNCTION vertical_game.rpc_emergency_draft_or_field_supply_atomic(UUID, TEXT, TEXT, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_emergency_draft_or_field_supply_atomic(UUID, TEXT, TEXT, UUID) TO service_role;
REVOKE ALL ON FUNCTION vertical_game.rpc_buy_merit_shop_atomic(UUID, TEXT, INT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_buy_merit_shop_atomic(UUID, TEXT, INT, TEXT, TEXT) TO service_role;
