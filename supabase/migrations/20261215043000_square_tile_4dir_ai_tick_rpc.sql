-- 사각 다이아몬드 타일 전환 (Park 승인): vertical_game.rpc_run_ai_faction_tick 4방향 연지 인접 판정 교체 (비파괴 CREATE OR REPLACE)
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
          AND EXISTS (
            SELECT 1 FROM vertical_game.hex_tiles own
            WHERE own.season_id = p_season_id
              AND own.owner_player_id = v_ai.id
              AND (ABS(own.q - t.q) + ABS(own.r - t.r)) = 1
          )
        ORDER BY (ABS(t.q - 20) + ABS(t.r - 20)) ASC LIMIT 1;
        IF v_target.q IS NOT NULL THEN
            UPDATE vertical_game.hex_tiles SET owner_player_id = v_ai.id, captured_at = now() WHERE season_id = p_season_id AND q = v_target.q AND r = v_target.r;
            v_expanded := v_expanded + 1;
        END IF;
    END LOOP;
    RETURN jsonb_build_object('skipped', false, 'expanded_tiles', v_expanded);
END;
$$;

REVOKE ALL ON FUNCTION vertical_game.rpc_run_ai_faction_tick(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_run_ai_faction_tick(UUID) TO service_role;
