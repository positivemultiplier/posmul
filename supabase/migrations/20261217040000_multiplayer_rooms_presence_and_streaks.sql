-- PosMul Game-SLG 22차 멀티플레이 진입·비공개방·온라인상태·체력판정수정·연참공유 비파괴 마이그레이션 (2026-12-17)
-- 원칙: 100% 비파괴, 방 코드는 런타임 랜덤 생성(레포 커밋 0건), PMC 직접 지급 금지, 로그인 실시즌 1x 고정

/* ===================== 1. #4 · #5 플레이어 비공개방 코드 & 온라인 상태 컬럼 ===================== */
ALTER TABLE vertical_game.players
  ADD COLUMN IF NOT EXISTS room_code TEXT,
  ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now();

/* ===================== 2. #4 비공개 테스트 시즌방 테이블 ===================== */
CREATE TABLE IF NOT EXISTS vertical_game.private_rooms (
  code TEXT PRIMARY KEY,
  season_id UUID NOT NULL REFERENCES vertical_game.seasons(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  host_player_id UUID REFERENCES vertical_game.players(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

/* ===================== 3. #14 타 플레이어 화면 인월드 연참·천하무쌍 공유 테이블 ===================== */
CREATE TABLE IF NOT EXISTS vertical_game.world_kill_streaks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id UUID NOT NULL REFERENCES vertical_game.seasons(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES vertical_game.players(id) ON DELETE CASCADE,
  player_nickname TEXT NOT NULL,
  streak_count INT NOT NULL DEFAULT 3,
  is_musou BOOLEAN NOT NULL DEFAULT FALSE,
  q INT NOT NULL,
  r INT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '45 seconds'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

/* ===================== 4. RLS 및 읽기 정책 ===================== */
ALTER TABLE vertical_game.private_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE vertical_game.world_kill_streaks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS private_rooms_select_all ON vertical_game.private_rooms;
CREATE POLICY private_rooms_select_all ON vertical_game.private_rooms FOR SELECT USING (true);

DROP POLICY IF EXISTS world_kill_streaks_select_all ON vertical_game.world_kill_streaks;
CREATE POLICY world_kill_streaks_select_all ON vertical_game.world_kill_streaks FOR SELECT USING (true);

/* ===================== 5. #4 비공개방 생성/참가/퇴장 원자 RPC ===================== */
CREATE OR REPLACE FUNCTION vertical_game.rpc_create_private_room_atomic(
  p_player_id UUID,
  p_name TEXT DEFAULT '비공개 테스트방'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
DECLARE
  v_player vertical_game.players%ROWTYPE;
  v_code TEXT;
  v_room_name TEXT;
  v_tries INT := 0;
BEGIN
  SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION '군주를 찾을 수 없습니다.'; END IF;

  v_room_name := COALESCE(NULLIF(trim(p_name), ''), format('%s 테스트방', v_player.nickname));

  LOOP
    v_tries := v_tries + 1;
    v_code := upper(substr(md5(gen_random_uuid()::text || clock_timestamp()::text), 1, 6));
    EXIT WHEN NOT EXISTS (SELECT 1 FROM vertical_game.private_rooms WHERE code = v_code) OR v_tries > 10;
  END LOOP;

  INSERT INTO vertical_game.private_rooms (code, season_id, name, host_player_id)
  VALUES (v_code, v_player.season_id, v_room_name, p_player_id);

  UPDATE vertical_game.players
  SET room_code = v_code, last_seen_at = now(), updated_at = now()
  WHERE id = p_player_id;

  RETURN jsonb_build_object(
    'ok', true,
    'room_code', v_code,
    'name', v_room_name,
    'host_player_id', p_player_id
  );
END;
$$;

CREATE OR REPLACE FUNCTION vertical_game.rpc_join_private_room_atomic(
  p_player_id UUID,
  p_code TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
DECLARE
  v_player vertical_game.players%ROWTYPE;
  v_room vertical_game.private_rooms%ROWTYPE;
  v_norm TEXT := upper(trim(COALESCE(p_code, '')));
BEGIN
  SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION '군주를 찾을 수 없습니다.'; END IF;

  SELECT * INTO v_room
  FROM vertical_game.private_rooms
  WHERE code = v_norm AND season_id = v_player.season_id;
  IF NOT FOUND THEN RAISE EXCEPTION '존재하지 않거나 만료된 테스트 방 코드입니다.'; END IF;

  UPDATE vertical_game.players
  SET room_code = v_room.code, last_seen_at = now(), updated_at = now()
  WHERE id = p_player_id;

  RETURN jsonb_build_object(
    'ok', true,
    'room_code', v_room.code,
    'name', v_room.name,
    'host_player_id', v_room.host_player_id
  );
END;
$$;

CREATE OR REPLACE FUNCTION vertical_game.rpc_leave_private_room_atomic(p_player_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
BEGIN
  UPDATE vertical_game.players
  SET room_code = NULL, last_seen_at = now(), updated_at = now()
  WHERE id = p_player_id;
  IF NOT FOUND THEN RAISE EXCEPTION '군주를 찾을 수 없습니다.'; END IF;
  RETURN jsonb_build_object('ok', true, 'room_code', NULL);
END;
$$;

/* ===================== 6. #5 온라인 상태 갱신 RPC ===================== */
CREATE OR REPLACE FUNCTION vertical_game.rpc_touch_player_presence_atomic(p_player_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
BEGIN
  UPDATE vertical_game.players SET last_seen_at = now() WHERE id = p_player_id;
  RETURN jsonb_build_object('ok', true, 'last_seen_at', now());
END;
$$;

/* ===================== 7. #8 체력 판정 버그 수정 (현재 체력 >= 필요 체력 단일 기준, 별도 최소 10 컷 제거!) ===================== */
CREATE OR REPLACE FUNCTION vertical_game.rpc_dispatch_march_atomic(
  p_player_id UUID,
  p_squad_id UUID,
  p_target_q INT,
  p_target_r INT,
  p_action_type TEXT,
  p_command_type TEXT,
  p_stamina_cost INT,
  p_duration_sec NUMERIC,
  p_predicted_json JSONB DEFAULT '{}'::jsonb,
  p_intercept_target_march_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
DECLARE
  v_player vertical_game.players%ROWTYPE;
  v_squad vertical_game.squads%ROWTYPE;
  v_cmd_pg vertical_game.player_generals%ROWTYPE;
  v_origin_q INT;
  v_origin_r INT;
  v_safe_cost INT;
  v_safe_sec NUMERIC;
  v_march_id UUID;
  v_before_stamina INT;
  v_after_stamina INT;
BEGIN
  SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION '군주를 찾을 수 없습니다.'; END IF;

  SELECT * INTO v_squad
  FROM vertical_game.squads
  WHERE id = p_squad_id AND player_id = p_player_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION '본인 소유 부대만 출진할 수 있습니다.'; END IF;

  IF v_squad.status NOT IN ('IDLE', 'GARRISONED') THEN
    RAISE EXCEPTION '이미 행군 중인 부대입니다.';
  END IF;
  IF v_squad.commander_pg_id IS NULL THEN
    RAISE EXCEPTION '부대에 주장을 배치한 뒤 출진해 주세요.';
  END IF;
  IF v_squad.troops_count < 100 THEN
    RAISE EXCEPTION '최소 100명 이상의 병력이 있어야 출진할 수 있습니다.';
  END IF;

  v_origin_q := CASE WHEN v_squad.status = 'GARRISONED' THEN v_squad.current_q ELSE v_player.home_q END;
  v_origin_r := CASE WHEN v_squad.status = 'GARRISONED' THEN v_squad.current_r ELSE v_player.home_r END;

  IF v_origin_q = p_target_q AND v_origin_r = p_target_r THEN
    RAISE EXCEPTION '현재 부대가 위치한 타일로는 행군할 수 없습니다.';
  END IF;

  SELECT * INTO v_cmd_pg
  FROM vertical_game.player_generals
  WHERE id = v_squad.commander_pg_id AND player_id = p_player_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION '주장 장수를 찾을 수 없습니다.'; END IF;

  v_safe_cost := GREATEST(0, LEAST(35, COALESCE(p_stamina_cost, 17)));
  v_before_stamina := v_cmd_pg.stamina;
  -- #8 수정: 현재 체력 >= 필요 체력이면 항상 출진 허용 (불필요한 최소 10 컷 제거!)
  IF v_before_stamina < v_safe_cost THEN
    RAISE EXCEPTION '주장 체력이 부족합니다 (필요 %, 현재 %/100).', v_safe_cost, v_before_stamina;
  END IF;

  UPDATE vertical_game.player_generals
  SET stamina = GREATEST(0, stamina - v_safe_cost)
  WHERE player_id = p_player_id
    AND id IN (v_squad.commander_pg_id, v_squad.vice1_pg_id, v_squad.vice2_pg_id);

  v_after_stamina := GREATEST(0, v_before_stamina - v_safe_cost);
  v_safe_sec := GREATEST(0.5, COALESCE(p_duration_sec, 8));

  UPDATE vertical_game.squads
  SET status = 'MARCHING', updated_at = now()
  WHERE id = v_squad.id;

  UPDATE vertical_game.players
  SET last_seen_at = now()
  WHERE id = p_player_id;

  INSERT INTO vertical_game.marches (
    season_id, player_id, squad_id, action_type, command_type,
    origin_q, origin_r, target_q, target_r,
    departed_at, arrives_at, status,
    stamina_spent, stamina_refunded, predicted_json, intercept_target_march_id
  ) VALUES (
    v_player.season_id, v_player.id, v_squad.id, COALESCE(p_action_type, 'OCCUPY'), COALESCE(p_command_type, 'OCCUPY'),
    v_origin_q, v_origin_r, p_target_q, p_target_r,
    now(), now() + make_interval(secs => v_safe_sec), 'MARCHING',
    v_safe_cost, FALSE, COALESCE(p_predicted_json, '{}'::jsonb), p_intercept_target_march_id
  ) RETURNING id INTO v_march_id;

  RETURN jsonb_build_object(
    'march_id', v_march_id,
    'origin_q', v_origin_q,
    'origin_r', v_origin_r,
    'stamina_spent', v_safe_cost,
    'before_stamina', v_before_stamina,
    'after_stamina', v_after_stamina,
    'duration_sec', v_safe_sec
  );
END;
$$;

/* ===================== 8. #14 연참·천하무쌍 월드 브로드캐스트 RPC ===================== */
CREATE OR REPLACE FUNCTION vertical_game.rpc_broadcast_kill_streak_atomic(
  p_player_id UUID,
  p_streak_count INT,
  p_is_musou BOOLEAN,
  p_q INT,
  p_r INT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
DECLARE
  v_player vertical_game.players%ROWTYPE;
  v_id UUID;
BEGIN
  SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id;
  IF NOT FOUND THEN RAISE EXCEPTION '군주를 찾을 수 없습니다.'; END IF;
  IF p_streak_count < 3 AND NOT p_is_musou THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'STREAK_TOO_LOW');
  END IF;

  INSERT INTO vertical_game.world_kill_streaks (
    season_id, player_id, player_nickname, streak_count, is_musou, q, r, expires_at
  ) VALUES (
    v_player.season_id, v_player.id, v_player.nickname,
    GREATEST(3, p_streak_count), COALESCE(p_is_musou, FALSE), p_q, p_r,
    now() + interval '45 seconds'
  ) RETURNING id INTO v_id;

  RETURN jsonb_build_object(
    'ok', true,
    'id', v_id,
    'player_nickname', v_player.nickname,
    'streak_count', GREATEST(3, p_streak_count),
    'is_musou', COALESCE(p_is_musou, FALSE)
  );
END;
$$;

/* ===================== 9. 권한 통제 & Realtime Publication 추가 ===================== */
REVOKE ALL ON FUNCTION vertical_game.rpc_create_private_room_atomic(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_create_private_room_atomic(UUID, TEXT) TO service_role;

REVOKE ALL ON FUNCTION vertical_game.rpc_join_private_room_atomic(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_join_private_room_atomic(UUID, TEXT) TO service_role;

REVOKE ALL ON FUNCTION vertical_game.rpc_leave_private_room_atomic(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_leave_private_room_atomic(UUID) TO service_role;

REVOKE ALL ON FUNCTION vertical_game.rpc_touch_player_presence_atomic(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_touch_player_presence_atomic(UUID) TO service_role;

REVOKE ALL ON FUNCTION vertical_game.rpc_broadcast_kill_streak_atomic(UUID, INT, BOOLEAN, INT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_broadcast_kill_streak_atomic(UUID, INT, BOOLEAN, INT, INT) TO service_role;

DO $$
DECLARE
  v_tbl TEXT;
BEGIN
  FOREACH v_tbl IN ARRAY ARRAY['private_rooms', 'world_kill_streaks']
  LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE vertical_game.%I', v_tbl);
    EXCEPTION WHEN duplicate_object THEN
      NULL;
    END;
  END LOOP;
END $$;
