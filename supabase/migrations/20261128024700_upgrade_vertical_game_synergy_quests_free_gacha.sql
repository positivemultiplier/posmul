-- ==============================================================================
-- Recursive Upgrade: 5대 진형 · 패업 임무 실제 보상 수령 · 무료 일일 명장 등용
-- ==============================================================================

ALTER TABLE vertical_game.players
    ADD COLUMN IF NOT EXISTS claimed_quests JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS last_free_summon_at TIMESTAMPTZ;

ALTER TABLE vertical_game.squads
    ADD COLUMN IF NOT EXISTS formation TEXT NOT NULL DEFAULT 'BALANCED';

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_squad_formation') THEN
        ALTER TABLE vertical_game.squads
            ADD CONSTRAINT chk_squad_formation
            CHECK (formation IN ('BALANCED', 'CRANE_WING', 'FISH_SCALE', 'SQUARE_SHIELD', 'SIEGE_RAM'));
    END IF;
END $$;

CREATE OR REPLACE FUNCTION vertical_game.rpc_claim_quest_reward(
    p_player_id UUID, p_quest_id TEXT, p_gold INT DEFAULT 0, p_food INT DEFAULT 0,
    p_wood INT DEFAULT 0, p_iron INT DEFAULT 0, p_stone INT DEFAULT 0, p_troops INT DEFAULT 0
) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = vertical_game, public AS $$
DECLARE v_player vertical_game.players%ROWTYPE; v_claimed JSONB;
BEGIN
    SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'PLAYER_NOT_FOUND'; END IF;
    v_claimed := COALESCE(v_player.claimed_quests, '[]'::jsonb);
    IF v_claimed ? p_quest_id THEN RAISE EXCEPTION 'QUEST_ALREADY_CLAIMED'; END IF;
    v_claimed := v_claimed || to_jsonb(p_quest_id);
    UPDATE vertical_game.players SET
        gold = gold + GREATEST(0, p_gold), food = LEAST(storage_cap, food + GREATEST(0, p_food)),
        wood = LEAST(storage_cap, wood + GREATEST(0, p_wood)), iron = LEAST(storage_cap, iron + GREATEST(0, p_iron)),
        stone = LEAST(storage_cap, stone + GREATEST(0, p_stone)),
        reserve_troops = LEAST(max_reserve_troops, reserve_troops + GREATEST(0, p_troops)),
        claimed_quests = v_claimed, updated_at = now()
    WHERE id = p_player_id;
    RETURN jsonb_build_object('claimed', true, 'quest_id', p_quest_id);
END;
$$;

CREATE OR REPLACE FUNCTION vertical_game.rpc_free_daily_gacha(
    p_player_id UUID, p_picked_general_id UUID, p_new_pity_count INT
) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = vertical_game, public AS $$
DECLARE v_player vertical_game.players%ROWTYPE; v_season vertical_game.seasons%ROWTYPE; v_cooldown INTERVAL; v_existing_id UUID; v_is_dup BOOLEAN := FALSE;
BEGIN
    SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'PLAYER_NOT_FOUND'; END IF;
    SELECT * INTO v_season FROM vertical_game.seasons WHERE id = v_player.season_id;
    v_cooldown := CASE WHEN COALESCE(v_season.speed_multiplier, 1) >= 5 THEN interval '1 hour' ELSE interval '12 hours' END;
    IF v_player.last_free_summon_at IS NOT NULL AND (now() - v_player.last_free_summon_at) < v_cooldown THEN
        RAISE EXCEPTION 'FREE_SUMMON_COOLDOWN';
    END IF;
    UPDATE vertical_game.players SET last_free_summon_at = now(), gacha_pity_count = GREATEST(0, p_new_pity_count), updated_at = now() WHERE id = p_player_id;
    SELECT id INTO v_existing_id FROM vertical_game.player_generals WHERE season_id = v_player.season_id AND player_id = p_player_id AND general_id = p_picked_general_id;
    IF v_existing_id IS NOT NULL THEN
        v_is_dup := TRUE;
        UPDATE vertical_game.player_generals SET stars = LEAST(5, stars + 1), exp = exp + 200, level = LEAST(50, 1 + ((exp + 200) / 250)) WHERE id = v_existing_id;
    ELSE
        INSERT INTO vertical_game.player_generals (season_id, player_id, general_id, level, exp) VALUES (v_player.season_id, p_player_id, p_picked_general_id, 1, 0);
    END IF;
    RETURN jsonb_build_object('general_id', p_picked_general_id, 'is_duplicate', v_is_dup, 'pity_count', p_new_pity_count);
END;
$$;

REVOKE ALL ON FUNCTION vertical_game.rpc_claim_quest_reward(UUID, TEXT, INT, INT, INT, INT, INT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_claim_quest_reward(UUID, TEXT, INT, INT, INT, INT, INT, INT) TO service_role;
REVOKE ALL ON FUNCTION vertical_game.rpc_free_daily_gacha(UUID, UUID, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_free_daily_gacha(UUID, UUID, INT) TO service_role;
