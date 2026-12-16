-- PosMul Game-SLG 멀티플레이 한 바퀴 비파괴 마이그레이션 (2026-12-17)
-- 원칙: 100% 비파괴(ADD COLUMN IF NOT EXISTS / CREATE TABLE IF NOT EXISTS / CREATE OR REPLACE FUNCTION)
-- 가드레일: 로그인 실시즌 1x 고정, PMP 훅만(PMC 직접 지급 없음), AI 기부 확정 금지, 기부 확정은 시즌 종료 정산에서만!

/* ===================== 1. #4 라운지 세력·역할·다음시즌 사전등록 DB 컬럼 ===================== */
ALTER TABLE vertical_game.players
  ADD COLUMN IF NOT EXISTS lounge_faction TEXT CHECK (lounge_faction IN ('WEI', 'SHU', 'WU')),
  ADD COLUMN IF NOT EXISTS lounge_role TEXT CHECK (lounge_role IN ('VANGUARD', 'ENGINEER', 'LOGISTICS', 'DEFENDER')),
  ADD COLUMN IF NOT EXISTS starter_general_code TEXT,
  ADD COLUMN IF NOT EXISTS next_season_preregistered BOOLEAN NOT NULL DEFAULT FALSE;

/* ===================== 2. #8 · #1 · #10 · #11 행군 원자 정산 컬럼 ===================== */
ALTER TABLE vertical_game.marches
  ADD COLUMN IF NOT EXISTS stamina_spent INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS stamina_refunded BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS command_type TEXT NOT NULL DEFAULT 'OCCUPY',
  ADD COLUMN IF NOT EXISTS intercept_target_march_id UUID REFERENCES vertical_game.marches(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS predicted_json JSONB NOT NULL DEFAULT '{}'::jsonb;

/* ===================== 3. #15 공유 공성(충차 운송·호위·1틱 공방) 컬럼 ===================== */
ALTER TABLE vertical_game.cities
  ADD COLUMN IF NOT EXISTS convoy_progress INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS convoy_target INT NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS escort_contributions_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS one_tick_ready BOOLEAN NOT NULL DEFAULT FALSE;

/* ===================== 4. #14 공유 도로 건설 프로젝트 테이블 ===================== */
CREATE TABLE IF NOT EXISTS vertical_game.road_projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id UUID NOT NULL REFERENCES vertical_game.seasons(id) ON DELETE CASCADE,
  q INT NOT NULL,
  r INT NOT NULL,
  required_points INT NOT NULL DEFAULT 100,
  current_points INT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'BUILDING' CHECK (status IN ('BUILDING', 'COMPLETED')),
  contributors_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (season_id, q, r)
);

/* ===================== 5. #17 서버 지령대열 영속화 테이블 ===================== */
CREATE TABLE IF NOT EXISTS vertical_game.squad_command_queues (
  squad_id UUID PRIMARY KEY REFERENCES vertical_game.squads(id) ON DELETE CASCADE,
  season_id UUID NOT NULL REFERENCES vertical_game.seasons(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES vertical_game.players(id) ON DELETE CASCADE,
  commands_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  current_index INT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'RUNNING' CHECK (status IN ('RUNNING', 'ABORTED', 'COMPLETED')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

/* ===================== 6. #19 공유 시즌 종료 정산 테이블 ===================== */
CREATE TABLE IF NOT EXISTS vertical_game.season_settlements (
  season_id UUID PRIMARY KEY REFERENCES vertical_game.seasons(id) ON DELETE CASCADE,
  settled_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  rankings_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  alliance_contributions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  confirmed_donations_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  summary TEXT NOT NULL DEFAULT ''
);

/* ===================== 7. #18 RLS 권한 규칙 (클라이언트 직접 위조 쓰기 전면 차단) ===================== */
ALTER TABLE vertical_game.road_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE vertical_game.squad_command_queues ENABLE ROW LEVEL SECURITY;
ALTER TABLE vertical_game.season_settlements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS road_projects_select_all ON vertical_game.road_projects;
CREATE POLICY road_projects_select_all ON vertical_game.road_projects FOR SELECT USING (true);

DROP POLICY IF EXISTS season_settlements_select_all ON vertical_game.season_settlements;
CREATE POLICY season_settlements_select_all ON vertical_game.season_settlements FOR SELECT USING (true);

DROP POLICY IF EXISTS squad_command_queues_select_own ON vertical_game.squad_command_queues;
CREATE POLICY squad_command_queues_select_own ON vertical_game.squad_command_queues
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM vertical_game.players p
      WHERE p.id = squad_command_queues.player_id AND p.user_id = auth.uid()
    )
  );

/* ===================== 8. #4 라운지 세력·역할 DB 저장 원자 RPC ===================== */
CREATE OR REPLACE FUNCTION vertical_game.rpc_save_lounge_selection_atomic(
  p_player_id UUID,
  p_faction TEXT,
  p_role TEXT,
  p_starter_code TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
DECLARE
  v_player vertical_game.players%ROWTYPE;
  v_color TEXT;
BEGIN
  IF p_faction NOT IN ('WEI', 'SHU', 'WU') THEN
    RAISE EXCEPTION '유효하지 않은 세력입니다.';
  END IF;
  IF p_role NOT IN ('VANGUARD', 'ENGINEER', 'LOGISTICS', 'DEFENDER') THEN
    RAISE EXCEPTION '유효하지 않은 역할입니다.';
  END IF;

  SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION '군주를 찾을 수 없습니다.'; END IF;

  v_color := CASE p_faction
    WHEN 'WEI' THEN '#2563EB'
    WHEN 'SHU' THEN '#16A34A'
    ELSE '#DC2626'
  END;

  UPDATE vertical_game.players
  SET
    lounge_faction = p_faction,
    lounge_role = p_role,
    starter_general_code = COALESCE(p_starter_code, starter_general_code),
    color_hex = v_color,
    updated_at = now()
  WHERE id = p_player_id;

  RETURN jsonb_build_object(
    'ok', true,
    'player_id', p_player_id,
    'lounge_faction', p_faction,
    'lounge_role', p_role,
    'color_hex', v_color
  );
END;
$$;

/* ===================== 9. #8 · #3 · #18 행군 생성 원자 RPC (체력 1회 차감 · 소유권 검증 · 동일타일 차단) ===================== */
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
  IF v_before_stamina < GREATEST(10, v_safe_cost) THEN
    RAISE EXCEPTION '주장 체력이 부족합니다 (필요 %, 현재 %/100).', v_safe_cost, v_before_stamina;
  END IF;

  -- 부대 소속 장수 체력 원자 1회 차감
  UPDATE vertical_game.player_generals
  SET stamina = GREATEST(0, stamina - v_safe_cost)
  WHERE player_id = p_player_id
    AND id IN (v_squad.commander_pg_id, v_squad.vice1_pg_id, v_squad.vice2_pg_id);

  v_after_stamina := GREATEST(0, v_before_stamina - v_safe_cost);
  v_safe_sec := GREATEST(0.5, COALESCE(p_duration_sec, 8));

  UPDATE vertical_game.squads
  SET status = 'MARCHING', updated_at = now()
  WHERE id = v_squad.id;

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

/* ===================== 10. #1 · #8 행군 취소·귀환 원자 RPC 업그레이드 (실제 지불 체력 50% 단 1회 환급 + 전보 기록) ===================== */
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
  v_cmd_pg vertical_game.player_generals%ROWTYPE;
  v_has_active BOOLEAN := FALSE;
  v_elapsed_sec NUMERIC := 0;
  v_total_sec NUMERIC := 1;
  v_progress NUMERIC := 0;
  v_mid_q INT;
  v_mid_r INT;
  v_dist INT;
  v_return_sec NUMERIC;
  v_before_stamina INT := 100;
  v_after_stamina INT := 100;
  v_actual_spent INT := 0;
  v_refund INT := 0;
  v_max_allowed INT := 100;
BEGIN
  SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION '군주를 찾을 수 없습니다.'; END IF;

  SELECT * INTO v_squad
  FROM vertical_game.squads
  WHERE id = p_squad_id AND player_id = p_player_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION '본인 소유 부대만 취소/귀환할 수 있습니다.'; END IF;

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
    RAISE EXCEPTION '출진 중이거나 현지 주둔 중인 부대만 취소/철수할 수 있습니다.';
  END IF;

  -- 실행 중인 지령대열이 있으면 자동 중단
  DELETE FROM vertical_game.squad_command_queues WHERE squad_id = v_squad.id;

  IF v_squad.commander_pg_id IS NOT NULL THEN
    SELECT * INTO v_cmd_pg FROM vertical_game.player_generals WHERE id = v_squad.commander_pg_id FOR UPDATE;
    IF FOUND THEN
      v_before_stamina := v_cmd_pg.stamina;
      v_after_stamina := v_cmd_pg.stamina;
    END IF;
  END IF;

  IF v_has_active AND v_march.action_type IN ('OCCUPY', 'SIEGE', 'REINFORCE') THEN
    v_elapsed_sec := GREATEST(0, EXTRACT(EPOCH FROM (now() - v_march.departed_at)));
    v_total_sec := GREATEST(1, EXTRACT(EPOCH FROM (v_march.arrives_at - v_march.departed_at)));
    v_progress := LEAST(0.95, GREATEST(0.15, v_elapsed_sec / v_total_sec));

    -- 실제 지불한 stamina_spent의 50% 단 1회 원자 환급 (출발 10초 이내 · 출진 전 체력 초과 방지!)
    v_actual_spent := GREATEST(0, COALESCE(v_march.stamina_spent, 0));
    IF v_elapsed_sec <= 10 AND COALESCE(v_march.stamina_refunded, FALSE) = FALSE AND v_actual_spent > 0 THEN
      v_max_allowed := LEAST(100, v_before_stamina + v_actual_spent);
      v_refund := GREATEST(0, LEAST(FLOOR(v_actual_spent * 0.5)::INT, v_max_allowed - v_before_stamina));
      IF v_refund > 0 THEN
        UPDATE vertical_game.player_generals
        SET stamina = LEAST(100, stamina + v_refund)
        WHERE player_id = p_player_id
          AND id IN (v_squad.commander_pg_id, v_squad.vice1_pg_id, v_squad.vice2_pg_id);
        v_after_stamina := LEAST(100, v_before_stamina + v_refund);
      END IF;
    END IF;

    UPDATE vertical_game.marches
    SET status = 'CANCELLED', stamina_refunded = TRUE
    WHERE id = v_march.id;

    v_mid_q := ROUND(v_march.origin_q + (v_march.target_q - v_march.origin_q) * v_progress)::INT;
    v_mid_r := ROUND(v_march.origin_r + (v_march.target_r - v_march.origin_r) * v_progress)::INT;
    v_dist := GREATEST(1, ABS(v_mid_q - v_player.home_q) + ABS(v_mid_r - v_player.home_r));
    v_return_sec := GREATEST(1, v_dist * 6);

    INSERT INTO vertical_game.marches (
      season_id, player_id, squad_id, action_type, command_type,
      origin_q, origin_r, target_q, target_r,
      departed_at, battle_ends_at, arrives_at, status, stamina_spent, stamina_refunded
    ) VALUES (
      v_player.season_id, v_player.id, v_squad.id, 'RETURN', 'RETURN',
      v_mid_q, v_mid_r, v_player.home_q, v_player.home_r,
      now(), now(), now() + make_interval(secs => v_return_sec), 'MARCHING', 0, TRUE
    );

    UPDATE vertical_game.squads
    SET status = 'MARCHING', current_q = v_mid_q, current_r = v_mid_r, updated_at = now()
    WHERE id = v_squad.id;

    INSERT INTO vertical_game.battle_reports (
      season_id, march_id, attacker_player_id, defender_player_id,
      target_q, target_r, outcome, attacker_losses, defender_losses, siege_damage, rounds_json, summary
    ) VALUES (
      v_player.season_id, v_march.id, v_player.id, NULL,
      v_player.home_q, v_player.home_r, 'DRAW', 0, 0, 0, '[]'::jsonb,
      format('[행군 취소 · 체력 환급] %s (%s,%s) 취소 — 체력 %s→%s/100 (+%s 환급, 지불 %s의 50%%) · 본성 (%s,%s) 복귀(%s초)',
        v_squad.name, v_march.target_q, v_march.target_r,
        v_before_stamina, v_after_stamina, v_refund, v_actual_spent,
        v_player.home_q, v_player.home_r, v_return_sec)
    );

    RETURN jsonb_build_object(
      'action', 'CANCELLED_MARCH',
      'recalled', true,
      'cancelled_march', true,
      'before_stamina', v_before_stamina,
      'after_stamina', v_after_stamina,
      'refunded_stamina', v_refund,
      'actual_spent_stamina', v_actual_spent,
      'return_seconds', v_return_sec
    );
  END IF;

  -- 현지 주둔 철수
  IF v_squad.current_q = v_player.home_q AND v_squad.current_r = v_player.home_r THEN
    UPDATE vertical_game.squads SET status = 'IDLE', updated_at = now() WHERE id = v_squad.id;
    RETURN jsonb_build_object('action', 'IMMEDIATE_IDLE', 'recalled', true, 'cancelled_march', false, 'immediate_idle', true, 'return_seconds', 0);
  END IF;

  v_dist := GREATEST(1, ABS(v_squad.current_q - v_player.home_q) + ABS(v_squad.current_r - v_player.home_r));
  v_return_sec := GREATEST(1, v_dist * 6);

  INSERT INTO vertical_game.marches (
    season_id, player_id, squad_id, action_type, command_type,
    origin_q, origin_r, target_q, target_r,
    departed_at, battle_ends_at, arrives_at, status, stamina_spent, stamina_refunded
  ) VALUES (
    v_player.season_id, v_player.id, v_squad.id, 'RETURN', 'RETURN',
    v_squad.current_q, v_squad.current_r, v_player.home_q, v_player.home_r,
    now(), now(), now() + make_interval(secs => v_return_sec), 'MARCHING', 0, TRUE
  );

  UPDATE vertical_game.squads SET status = 'MARCHING', updated_at = now() WHERE id = v_squad.id;
  RETURN jsonb_build_object('action', 'RETURNING', 'recalled', true, 'cancelled_march', false, 'immediate_idle', false, 'return_seconds', v_return_sec);
END;
$$;

/* ===================== 11. #10 적 행군 요격 서버 원자 정산 RPC (양쪽 전보 동일 기록!) ===================== */
CREATE OR REPLACE FUNCTION vertical_game.rpc_intercept_march_atomic(
  p_defender_player_id UUID,
  p_defender_squad_id UUID,
  p_enemy_march_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
DECLARE
  v_def_player vertical_game.players%ROWTYPE;
  v_def_squad vertical_game.squads%ROWTYPE;
  v_enemy_march vertical_game.marches%ROWTYPE;
  v_enemy_squad vertical_game.squads%ROWTYPE;
  v_enemy_player vertical_game.players%ROWTYPE;
  v_def_power INT;
  v_atk_power INT;
  v_intercept_won BOOLEAN;
  v_def_losses INT;
  v_atk_losses INT;
  v_mid_q INT;
  v_mid_r INT;
  v_report_id UUID;
  v_summary TEXT;
  v_ret_dist INT;
BEGIN
  SELECT * INTO v_def_player FROM vertical_game.players WHERE id = p_defender_player_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION '요격 군주를 찾을 수 없습니다.'; END IF;

  SELECT * INTO v_def_squad
  FROM vertical_game.squads
  WHERE id = p_defender_squad_id AND player_id = p_defender_player_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION '본인 소유 부대로만 요격할 수 있습니다.'; END IF;
  IF v_def_squad.status NOT IN ('IDLE', 'GARRISONED') OR v_def_squad.troops_count < 100 THEN
    RAISE EXCEPTION '요격 가능한 대기/주둔 부대(병력 100+)가 아닙니다.';
  END IF;

  SELECT * INTO v_enemy_march
  FROM vertical_game.marches
  WHERE id = p_enemy_march_id AND status = 'MARCHING' AND action_type IN ('OCCUPY', 'SIEGE')
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION '요격 가능한 접근 중 적 행군을 찾을 수 없습니다.'; END IF;
  IF v_enemy_march.player_id = p_defender_player_id THEN
    RAISE EXCEPTION '본인 부대는 요격할 수 없습니다.';
  END IF;

  SELECT * INTO v_enemy_squad FROM vertical_game.squads WHERE id = v_enemy_march.squad_id FOR UPDATE;
  SELECT * INTO v_enemy_player FROM vertical_game.players WHERE id = v_enemy_march.player_id FOR UPDATE;

  v_mid_q := ROUND((v_enemy_march.origin_q + v_enemy_march.target_q) / 2.0)::INT;
  v_mid_r := ROUND((v_enemy_march.origin_r + v_enemy_march.target_r) / 2.0)::INT;

  -- 서버 권위 전력 비교 & 손실 상한(승리 12%, 패배 30%) 정산
  v_def_power := GREATEST(100, v_def_squad.troops_count);
  v_atk_power := GREATEST(100, v_enemy_squad.troops_count);
  v_intercept_won := v_def_power >= v_atk_power;

  IF v_intercept_won THEN
    v_def_losses := GREATEST(1, ROUND(v_def_squad.troops_count * 0.12)::INT);
    v_atk_losses := GREATEST(1, ROUND(v_enemy_squad.troops_count * 0.30)::INT);

    UPDATE vertical_game.marches SET status = 'CANCELLED' WHERE id = v_enemy_march.id;

    v_ret_dist := GREATEST(1, ABS(v_mid_q - v_enemy_player.home_q) + ABS(v_mid_r - v_enemy_player.home_r));
    INSERT INTO vertical_game.marches (
      season_id, player_id, squad_id, action_type, command_type,
      origin_q, origin_r, target_q, target_r,
      departed_at, battle_ends_at, arrives_at, status, battle_outcome
    ) VALUES (
      v_enemy_player.season_id, v_enemy_player.id, v_enemy_squad.id, 'RETURN', 'RETURN',
      v_mid_q, v_mid_r, v_enemy_player.home_q, v_enemy_player.home_r,
      now(), now(), now() + make_interval(secs => v_ret_dist * 6), 'MARCHING', 'DEFEAT'
    );

    UPDATE vertical_game.squads
    SET troops_count = GREATEST(100, troops_count - v_atk_losses), updated_at = now()
    WHERE id = v_enemy_squad.id;

    UPDATE vertical_game.squads
    SET troops_count = GREATEST(100, troops_count - v_def_losses), updated_at = now()
    WHERE id = v_def_squad.id;

    v_summary := format('[요격 성공] %s(%s)이 (%s,%s) 경로에서 %s(%s) 행군을 차단 격퇴! 요격군 손실 -%s명 vs 공격군 손실 -%s명 (산개 귀환)',
      v_def_player.nickname, v_def_squad.name, v_mid_q, v_mid_r,
      v_enemy_player.nickname, v_enemy_squad.name, v_def_losses, v_atk_losses);
  ELSE
    v_def_losses := GREATEST(1, ROUND(v_def_squad.troops_count * 0.30)::INT);
    v_atk_losses := GREATEST(1, ROUND(v_enemy_squad.troops_count * 0.12)::INT);

    UPDATE vertical_game.squads
    SET troops_count = GREATEST(100, troops_count - v_atk_losses), updated_at = now()
    WHERE id = v_enemy_squad.id;

    UPDATE vertical_game.squads
    SET troops_count = GREATEST(100, troops_count - v_def_losses), status = 'IDLE',
        current_q = v_def_player.home_q, current_r = v_def_player.home_r, updated_at = now()
    WHERE id = v_def_squad.id;

    v_summary := format('[요격 실패] %s(%s)이 (%s,%s)에서 %s(%s)을 저지하지 못함! 요격군 손실 -%s명(본성 철수) vs 공격군 손실 -%s명(행군 계속)',
      v_def_player.nickname, v_def_squad.name, v_mid_q, v_mid_r,
      v_enemy_player.nickname, v_enemy_squad.name, v_def_losses, v_atk_losses);
  END IF;

  -- 양쪽 모두 getRecentBattleReports(attacker_player_id OR defender_player_id)로 동일 전보 조회!
  INSERT INTO vertical_game.battle_reports (
    season_id, march_id, attacker_player_id, defender_player_id,
    target_q, target_r, outcome, attacker_losses, defender_losses, siege_damage, rounds_json, summary
  ) VALUES (
    v_def_player.season_id, v_enemy_march.id, v_enemy_player.id, v_def_player.id,
    v_mid_q, v_mid_r, CASE WHEN v_intercept_won THEN 'DEFEAT' ELSE 'VICTORY' END,
    v_atk_losses, v_def_losses, 0, '[]'::jsonb, v_summary
  ) RETURNING id INTO v_report_id;

  -- 요격 부대 체력 -15 원자 차감
  UPDATE vertical_game.player_generals
  SET stamina = GREATEST(0, stamina - 15)
  WHERE player_id = p_defender_player_id
    AND id IN (v_def_squad.commander_pg_id, v_def_squad.vice1_pg_id, v_def_squad.vice2_pg_id);

  RETURN jsonb_build_object(
    'ok', true,
    'intercept_won', v_intercept_won,
    'report_id', v_report_id,
    'mid_q', v_mid_q,
    'mid_r', v_mid_r,
    'attacker_losses', v_atk_losses,
    'defender_losses', v_def_losses,
    'summary', v_summary
  );
END;
$$;

/* ===================== 12. #14 공유 도로 건설 기여 원자 RPC ===================== */
CREATE OR REPLACE FUNCTION vertical_game.rpc_contribute_road_atomic(
  p_player_id UUID,
  p_q INT,
  p_r INT,
  p_points INT DEFAULT 50
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
DECLARE
  v_player vertical_game.players%ROWTYPE;
  v_tile vertical_game.hex_tiles%ROWTYPE;
  v_proj vertical_game.road_projects%ROWTYPE;
  v_add INT;
  v_prev_contrib INT;
  v_next_points INT;
  v_completed BOOLEAN := FALSE;
BEGIN
  SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION '군주를 찾을 수 없습니다.'; END IF;

  SELECT * INTO v_tile
  FROM vertical_game.hex_tiles
  WHERE season_id = v_player.season_id AND q = p_q AND r = p_r
  FOR UPDATE;
  IF NOT FOUND OR v_tile.terrain IN ('MOUNTAIN', 'RIVER') THEN
    RAISE EXCEPTION '도로를 건설할 수 없는 지형입니다.';
  END IF;

  -- 공병 역할이면 기여도 1.5배 우대!
  v_add := CASE WHEN v_player.lounge_role = 'ENGINEER' THEN ROUND(GREATEST(10, LEAST(100, p_points)) * 1.5)::INT ELSE GREATEST(10, LEAST(100, p_points)) END;

  INSERT INTO vertical_game.road_projects (season_id, q, r, required_points, current_points, status, contributors_json)
  VALUES (v_player.season_id, p_q, p_r, 100, 0, 'BUILDING', '{}'::jsonb)
  ON CONFLICT (season_id, q, r) DO NOTHING;

  SELECT * INTO v_proj
  FROM vertical_game.road_projects
  WHERE season_id = v_player.season_id AND q = p_q AND r = p_r
  FOR UPDATE;

  IF v_proj.status = 'COMPLETED' OR v_tile.is_road THEN
    RETURN jsonb_build_object('ok', true, 'already_completed', true, 'current_points', v_proj.current_points, 'required_points', v_proj.required_points);
  END IF;

  v_prev_contrib := COALESCE((v_proj.contributors_json ->> p_player_id::text)::INT, 0);
  v_next_points := LEAST(v_proj.required_points, v_proj.current_points + v_add);
  v_completed := v_next_points >= v_proj.required_points;

  UPDATE vertical_game.road_projects
  SET
    current_points = v_next_points,
    status = CASE WHEN v_completed THEN 'COMPLETED' ELSE 'BUILDING' END,
    contributors_json = jsonb_set(v_proj.contributors_json, ARRAY[p_player_id::text], to_jsonb(v_prev_contrib + v_add), true),
    completed_at = CASE WHEN v_completed THEN now() ELSE NULL END,
    updated_at = now()
  WHERE id = v_proj.id;

  IF v_completed THEN
    UPDATE vertical_game.hex_tiles
    SET is_road = TRUE, updated_at = now()
    WHERE season_id = v_player.season_id AND q = p_q AND r = p_r;
  END IF;

  UPDATE vertical_game.players
  SET merit_points = COALESCE(merit_points, 0) + v_add, updated_at = now()
  WHERE id = p_player_id;

  RETURN jsonb_build_object(
    'ok', true,
    'already_completed', false,
    'added_points', v_add,
    'current_points', v_next_points,
    'required_points', v_proj.required_points,
    'completed', v_completed
  );
END;
$$;

/* ===================== 13. #15 공유 공성 충차 운송·호위 기여 원자 RPC ===================== */
CREATE OR REPLACE FUNCTION vertical_game.rpc_contribute_city_siege_convoy_atomic(
  p_player_id UUID,
  p_city_id UUID,
  p_points INT DEFAULT 35
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
DECLARE
  v_player vertical_game.players%ROWTYPE;
  v_city vertical_game.cities%ROWTYPE;
  v_add INT;
  v_prev INT;
  v_next INT;
  v_ready BOOLEAN;
BEGIN
  SELECT * INTO v_player FROM vertical_game.players WHERE id = p_player_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION '군주를 찾을 수 없습니다.'; END IF;

  SELECT * INTO v_city FROM vertical_game.cities WHERE id = p_city_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION '성채를 찾을 수 없습니다.'; END IF;

  v_add := CASE WHEN v_player.lounge_role IN ('ENGINEER', 'LOGISTICS') THEN ROUND(GREATEST(10, LEAST(100, p_points)) * 1.5)::INT ELSE GREATEST(10, LEAST(100, p_points)) END;
  v_prev := COALESCE((v_city.escort_contributions_json ->> p_player_id::text)::INT, 0);
  v_next := LEAST(v_city.convoy_target, v_city.convoy_progress + v_add);
  v_ready := v_next >= v_city.convoy_target;

  UPDATE vertical_game.cities
  SET
    convoy_progress = v_next,
    one_tick_ready = v_ready,
    escort_contributions_json = jsonb_set(v_city.escort_contributions_json, ARRAY[p_player_id::text], to_jsonb(v_prev + v_add), true),
    updated_at = now()
  WHERE id = p_city_id;

  INSERT INTO vertical_game.city_siege_contributions (season_id, city_id, player_id, alliance_id, total_siege_damage, total_garrison_damage)
  VALUES (v_city.season_id, p_city_id, p_player_id, v_player.alliance_id, v_add * 2, v_add)
  ON CONFLICT (season_id, city_id, player_id)
  DO UPDATE SET
    total_siege_damage = vertical_game.city_siege_contributions.total_siege_damage + (v_add * 2),
    total_garrison_damage = vertical_game.city_siege_contributions.total_garrison_damage + v_add,
    updated_at = now();

  UPDATE vertical_game.players
  SET merit_points = COALESCE(merit_points, 0) + v_add, updated_at = now()
  WHERE id = p_player_id;

  RETURN jsonb_build_object(
    'ok', true,
    'added_points', v_add,
    'convoy_progress', v_next,
    'convoy_target', v_city.convoy_target,
    'one_tick_ready', v_ready
  );
END;
$$;

/* ===================== 14. #16 인간 인원 비례 AI 밀도 축소 + 인간 영지/스폰 침범 금지 ===================== */
CREATE OR REPLACE FUNCTION vertical_game.rpc_run_ai_faction_tick(p_season_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
DECLARE
  v_season vertical_game.seasons%ROWTYPE;
  v_ai RECORD;
  v_target RECORD;
  v_human_count INT := 0;
  v_ai_tile_cap INT := 35;
  v_expanded INT := 0;
BEGIN
  SELECT * INTO v_season FROM vertical_game.seasons WHERE id = p_season_id FOR UPDATE;
  IF NOT FOUND OR v_season.status <> 'ACTIVE' THEN RETURN jsonb_build_object('skipped', true); END IF;
  IF now() - v_season.last_ai_tick_at < interval '90 seconds' THEN
    RETURN jsonb_build_object('skipped', true, 'reason', 'COOLDOWN');
  END IF;

  UPDATE vertical_game.seasons SET last_ai_tick_at = now() WHERE id = p_season_id;

  -- 인간 플레이어 수 비례 AI 최대 영지 축소 (인간이 늘면 AI 밀도 자동 축소!)
  SELECT count(*) INTO v_human_count
  FROM vertical_game.players
  WHERE season_id = p_season_id AND faction_type = 'USER';

  v_ai_tile_cap := GREATEST(8, 35 - (v_human_count * 5));

  FOR v_ai IN SELECT id, nickname FROM vertical_game.players WHERE season_id = p_season_id AND faction_type = 'AI' LOOP
    IF (SELECT count(*) FROM vertical_game.hex_tiles WHERE season_id = p_season_id AND owner_player_id = v_ai.id) >= v_ai_tile_cap THEN
      CONTINUE;
    END IF;

    -- 무주지(owner_player_id IS NULL)만 확장 + 인간 주성 반경 4칸 이내 스폰/침범 원천 차단!
    SELECT t.q, t.r INTO v_target
    FROM vertical_game.hex_tiles t
    WHERE t.season_id = p_season_id
      AND t.owner_player_id IS NULL
      AND t.city_id IS NULL
      AND t.terrain NOT IN ('MOUNTAIN', 'RIVER')
      AND NOT EXISTS (
        SELECT 1 FROM vertical_game.players hp
        WHERE hp.season_id = p_season_id
          AND hp.faction_type = 'USER'
          AND (ABS(hp.home_q - t.q) + ABS(hp.home_r - t.r)) <= 4
      )
      AND EXISTS (
        SELECT 1 FROM vertical_game.hex_tiles own
        WHERE own.season_id = p_season_id
          AND own.owner_player_id = v_ai.id
          AND (ABS(own.q - t.q) + ABS(own.r - t.r)) = 1
      )
    ORDER BY (ABS(t.q - 20) + ABS(t.r - 20)) ASC
    LIMIT 1;

    IF v_target.q IS NOT NULL THEN
      UPDATE vertical_game.hex_tiles
      SET owner_player_id = v_ai.id, captured_at = now(), updated_at = now()
      WHERE season_id = p_season_id AND q = v_target.q AND r = v_target.r AND owner_player_id IS NULL;
      v_expanded := v_expanded + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'skipped', false,
    'human_count', v_human_count,
    'ai_tile_cap', v_ai_tile_cap,
    'expanded_tiles', v_expanded
  );
END;
$$;

/* ===================== 15. #15 · #19 공유 시즌 종료 정산 & 기부 확정(인간 전용!) & 다음 시즌 사전등록 ===================== */
CREATE OR REPLACE FUNCTION vertical_game.rpc_finalize_season_settlement_atomic(p_season_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
DECLARE
  v_season vertical_game.seasons%ROWTYPE;
  v_existing vertical_game.season_settlements%ROWTYPE;
  v_rankings JSONB := '[]'::jsonb;
  v_alliances JSONB := '[]'::jsonb;
  v_donations JSONB := '[]'::jsonb;
  v_city RECORD;
  v_bounty vertical_game.city_donation_bounties%ROWTYPE;
  v_owner vertical_game.players%ROWTYPE;
  v_winner_label TEXT;
  v_summary TEXT;
BEGIN
  SELECT * INTO v_season FROM vertical_game.seasons WHERE id = p_season_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION '시즌을 찾을 수 없습니다.'; END IF;

  SELECT * INTO v_existing FROM vertical_game.season_settlements WHERE season_id = p_season_id;
  IF FOUND THEN
    RETURN jsonb_build_object(
      'already_settled', true,
      'rankings', v_existing.rankings_json,
      'alliance_contributions', v_existing.alliance_contributions_json,
      'confirmed_donations', v_existing.confirmed_donations_json,
      'summary', v_existing.summary
    );
  END IF;

  -- 1) 인간 플레이어 랭킹 (공병·운송 ×1.5 역할 우대 반영)
  SELECT COALESCE(jsonb_agg(row_to_json(r)), '[]'::jsonb) INTO v_rankings
  FROM (
    SELECT
      p.id AS "playerId",
      p.nickname,
      COALESCE(p.lounge_role, 'VANGUARD') AS role,
      ROUND(
        (COALESCE(p.merit_points, 0) + (SELECT count(*) * 80 FROM vertical_game.hex_tiles t WHERE t.season_id = p_season_id AND t.owner_player_id = p.id))
        * CASE WHEN p.lounge_role IN ('ENGINEER', 'LOGISTICS') THEN 1.5 WHEN p.lounge_role = 'DEFENDER' THEN 1.2 ELSE 1.0 END
      )::INT AS score
    FROM vertical_game.players p
    WHERE p.season_id = p_season_id AND p.faction_type = 'USER'
    ORDER BY score DESC
    LIMIT 50
  ) r;

  -- 2) 인간 플레이어/연맹 소유 성채만 시즌 종료 기부 확정 (AI 기부 확정 원천 금지!)
  FOR v_city IN
    SELECT * FROM vertical_game.cities
    WHERE season_id = p_season_id AND owner_player_id IS NOT NULL
    FOR UPDATE
  LOOP
    SELECT * INTO v_owner FROM vertical_game.players WHERE id = v_city.owner_player_id;
    IF NOT FOUND OR v_owner.faction_type <> 'USER' THEN
      CONTINUE;
    END IF;

    SELECT * INTO v_bounty FROM vertical_game.city_donation_bounties WHERE city_id = v_city.id FOR UPDATE;
    IF v_city.owner_alliance_id IS NOT NULL THEN
      SELECT format('[%s] %s', a.tag, v_owner.nickname) INTO v_winner_label
      FROM vertical_game.alliances a WHERE a.id = v_city.owner_alliance_id;
    ELSE
      v_winner_label := format('%s 군주', v_owner.nickname);
    END IF;

    UPDATE vertical_game.cities SET status = 'DONATED', updated_at = now() WHERE id = v_city.id;
    IF v_bounty.id IS NOT NULL THEN
      UPDATE vertical_game.city_donation_bounties
      SET status = 'DONATED', winner_label = v_winner_label, winner_alliance_id = v_city.owner_alliance_id,
          mvp_player_id = v_owner.id, confirmed_at = now(), updated_at = now()
      WHERE id = v_bounty.id;

      IF v_city.owner_alliance_id IS NOT NULL THEN
        UPDATE vertical_game.alliances
        SET total_donated_krw = total_donated_krw + v_bounty.estimated_value_krw
        WHERE id = v_city.owner_alliance_id;
      END IF;

      v_donations := v_donations || jsonb_build_array(jsonb_build_object(
        'cityId', v_city.id,
        'cityName', v_city.name,
        'winnerLabel', v_winner_label,
        'bountyTitle', v_bounty.bounty_title,
        'estimatedValueKrw', v_bounty.estimated_value_krw
      ));
    END IF;
  END LOOP;

  -- 3) 동맹 기여 집계
  SELECT COALESCE(jsonb_agg(row_to_json(a)), '[]'::jsonb) INTO v_alliances
  FROM (
    SELECT
      al.id AS "allianceId",
      al.name,
      al.tag,
      COALESCE((SELECT SUM(COALESCE(p.merit_points, 0)) FROM vertical_game.players p WHERE p.alliance_id = al.id AND p.faction_type = 'USER'), 0)::INT AS "totalScore",
      al.total_donated_krw AS "totalDonatedKrw"
    FROM vertical_game.alliances al
    WHERE al.season_id = p_season_id
    ORDER BY "totalDonatedKrw" DESC, "totalScore" DESC
  ) a;

  v_summary := format('시즌 [%s] 종료 정산 완료 · 참가 랭킹 %s명 · 기부 확정 %s건', v_season.name, jsonb_array_length(v_rankings), jsonb_array_length(v_donations));

  INSERT INTO vertical_game.season_settlements (
    season_id, settled_at, rankings_json, alliance_contributions_json, confirmed_donations_json, summary
  ) VALUES (
    p_season_id, now(), v_rankings, v_alliances, v_donations, v_summary
  );

  RETURN jsonb_build_object(
    'already_settled', false,
    'rankings', v_rankings,
    'alliance_contributions', v_alliances,
    'confirmed_donations', v_donations,
    'summary', v_summary
  );
END;
$$;

CREATE OR REPLACE FUNCTION vertical_game.rpc_preregister_next_season_atomic(p_player_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
BEGIN
  UPDATE vertical_game.players
  SET next_season_preregistered = TRUE, updated_at = now()
  WHERE id = p_player_id;
  IF NOT FOUND THEN RAISE EXCEPTION '군주를 찾을 수 없습니다.'; END IF;
  RETURN jsonb_build_object('ok', true, 'player_id', p_player_id, 'preregistered', true);
END;
$$;

/* ===================== 16. 권한 통제 (오직 service_role만 RPC 실행 허용) ===================== */
REVOKE ALL ON FUNCTION vertical_game.rpc_save_lounge_selection_atomic(UUID, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_save_lounge_selection_atomic(UUID, TEXT, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION vertical_game.rpc_dispatch_march_atomic(UUID, UUID, INT, INT, TEXT, TEXT, INT, NUMERIC, JSONB, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_dispatch_march_atomic(UUID, UUID, INT, INT, TEXT, TEXT, INT, NUMERIC, JSONB, UUID) TO service_role;

REVOKE ALL ON FUNCTION vertical_game.rpc_recall_squad_atomic(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_recall_squad_atomic(UUID, UUID) TO service_role;

REVOKE ALL ON FUNCTION vertical_game.rpc_intercept_march_atomic(UUID, UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_intercept_march_atomic(UUID, UUID, UUID) TO service_role;

REVOKE ALL ON FUNCTION vertical_game.rpc_contribute_road_atomic(UUID, INT, INT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_contribute_road_atomic(UUID, INT, INT, INT) TO service_role;

REVOKE ALL ON FUNCTION vertical_game.rpc_contribute_city_siege_convoy_atomic(UUID, UUID, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_contribute_city_siege_convoy_atomic(UUID, UUID, INT) TO service_role;

REVOKE ALL ON FUNCTION vertical_game.rpc_run_ai_faction_tick(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_run_ai_faction_tick(UUID) TO service_role;

REVOKE ALL ON FUNCTION vertical_game.rpc_finalize_season_settlement_atomic(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_finalize_season_settlement_atomic(UUID) TO service_role;

REVOKE ALL ON FUNCTION vertical_game.rpc_preregister_next_season_atomic(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_preregister_next_season_atomic(UUID) TO service_role;

/* ===================== 17. #9 · #12 Realtime Publication 비파괴 확장 ===================== */
DO $$
DECLARE
  v_tbl TEXT;
BEGIN
  FOREACH v_tbl IN ARRAY ARRAY['hex_tiles', 'players', 'cities', 'road_projects', 'squad_command_queues', 'season_settlements']
  LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE vertical_game.%I', v_tbl);
    EXCEPTION WHEN duplicate_object THEN
      NULL;
    END;
  END LOOP;
END $$;
