-- ============================================================================
-- Sprint 7: 토지 점령/공성 출진 중(OCCUPY/SIEGE/REINFORCE) 즉시 행군 취소(회군) 지원
-- 스키마 격리: vertical_game 전용
-- ============================================================================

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
    v_march vertical_game.marches%ROWTYPE;
    v_has_active BOOLEAN := FALSE;
    v_elapsed_sec NUMERIC := 0;
    v_total_sec NUMERIC := 1;
    v_progress NUMERIC := 0;
    v_mid_q INT;
    v_mid_r INT;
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

    SELECT * INTO v_march
    FROM vertical_game.marches m
    WHERE m.squad_id = v_squad.id
      AND m.status = 'MARCHING'
      AND m.action_type IN ('OCCUPY', 'SIEGE', 'REINFORCE', 'REMATCH')
    ORDER BY m.departed_at DESC
    LIMIT 1
    FOR UPDATE;

    v_has_active := FOUND;

    IF v_squad.status <> 'GARRISONED' AND NOT v_has_active THEN
        RAISE EXCEPTION '출진 중이거나 현지 주둔·연속 전투 중인 부대만 취소/철수할 수 있습니다.';
    END IF;

    IF v_has_active AND v_march.action_type IN ('OCCUPY', 'SIEGE', 'REINFORCE') THEN
        UPDATE vertical_game.marches SET status = 'CANCELLED' WHERE id = v_march.id;

        v_elapsed_sec := GREATEST(0, EXTRACT(EPOCH FROM (now() - v_march.departed_at)));
        v_total_sec := GREATEST(1, EXTRACT(EPOCH FROM (v_march.arrives_at - v_march.departed_at)));
        v_progress := LEAST(0.95, v_elapsed_sec / v_total_sec);

        IF v_elapsed_sec <= 1.5 AND v_march.origin_q = v_player.home_q AND v_march.origin_r = v_player.home_r THEN
            UPDATE vertical_game.squads
            SET status = 'IDLE', current_q = v_player.home_q, current_r = v_player.home_r, updated_at = now()
            WHERE id = v_squad.id;
            RETURN jsonb_build_object('recalled', true, 'cancelled_march', true, 'immediate_idle', true, 'return_seconds', 0);
        END IF;

        v_mid_q := ROUND(v_march.origin_q + (v_march.target_q - v_march.origin_q) * v_progress)::INT;
        v_mid_r := ROUND(v_march.origin_r + (v_march.target_r - v_march.origin_r) * v_progress)::INT;
        v_return_sec := GREATEST(2, CEIL(v_elapsed_sec * 0.5)::INT);

        INSERT INTO vertical_game.marches (
            season_id, player_id, squad_id, action_type,
            origin_q, origin_r, target_q, target_r,
            departed_at, battle_ends_at, arrives_at, status
        ) VALUES (
            v_player.season_id, v_player.id, v_squad.id, 'RETURN',
            v_mid_q, v_mid_r, v_player.home_q, v_player.home_r,
            now(), now(), now() + make_interval(secs => v_return_sec), 'MARCHING'
        );

        UPDATE vertical_game.squads
        SET status = 'MARCHING', current_q = v_mid_q, current_r = v_mid_r, updated_at = now()
        WHERE id = v_squad.id;

        RETURN jsonb_build_object('recalled', true, 'cancelled_march', true, 'immediate_idle', false, 'return_seconds', v_return_sec);
    END IF;

    IF v_has_active AND v_march.action_type = 'REMATCH' THEN
        UPDATE vertical_game.marches
        SET status = 'CANCELLED'
        WHERE squad_id = v_squad.id AND status = 'MARCHING' AND action_type = 'REMATCH';
    END IF;

    IF v_squad.current_q = v_player.home_q AND v_squad.current_r = v_player.home_r THEN
        UPDATE vertical_game.squads SET status = 'IDLE', updated_at = now() WHERE id = v_squad.id;
        RETURN jsonb_build_object('recalled', true, 'cancelled_march', false, 'immediate_idle', true, 'return_seconds', 0);
    END IF;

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

    UPDATE vertical_game.squads SET status = 'MARCHING', updated_at = now() WHERE id = v_squad.id;

    RETURN jsonb_build_object('recalled', true, 'cancelled_march', false, 'immediate_idle', false, 'return_seconds', v_return_sec);
END;
$$;

REVOKE ALL ON FUNCTION vertical_game.rpc_recall_squad_atomic(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_recall_squad_atomic(UUID, UUID) TO service_role;
