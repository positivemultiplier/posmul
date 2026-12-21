-- PosMul Housing-Pro v2: '함께 달리기' (/lounge) 페이스메이커 라운지 스키마 & 원자적 RPC
-- 가드레일: vertical_housing 스키마 전용 · 전 테이블 RLS ON · 쓰기 (select auth.uid()) = user_id 강제
-- 경제 불변식: grant_vertical_pmp_capped 일일 300 PMP 상한 공유 · PMC 직접 지급 금지

CREATE SCHEMA IF NOT EXISTS vertical_housing;

-- 1. 라운지 프로필 (직장인 / 전업 리그 · 익명 마스킹 닉네임 · 연속 스트릭)
CREATE TABLE IF NOT EXISTS vertical_housing.lounge_profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  league TEXT NOT NULL DEFAULT 'WORKER' CHECK (league IN ('WORKER', 'FULLTIME')),
  nickname TEXT NOT NULL CHECK (char_length(nickname) BETWEEN 1 AND 12),
  streak_days INT NOT NULL DEFAULT 0,
  last_active_logical_date DATE NULL,
  league_changed_at TIMESTAMPTZ NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. 주간 페이스메이커 점수 (월요일 04:00 KST 기준 week_key)
CREATE TABLE IF NOT EXISTS vertical_housing.lounge_weekly_scores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  week_key TEXT NOT NULL,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  league TEXT NOT NULL CHECK (league IN ('WORKER', 'FULLTIME')),
  ox_graduated_count INT NOT NULL DEFAULT 0,
  rounds_completed_count INT NOT NULL DEFAULT 0,
  scans_count INT NOT NULL DEFAULT 0,
  pledge_days_count INT NOT NULL DEFAULT 0,
  total_score INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (week_key, user_id)
);

CREATE INDEX IF NOT EXISTS idx_lounge_weekly_scores_board
  ON vertical_housing.lounge_weekly_scores (week_key, league, total_score DESC, updated_at ASC);

-- 3. 오늘의 한 줄 다짐 (04:00 KST 논리 일자 기준 1일 1건)
CREATE TABLE IF NOT EXISTS vertical_housing.lounge_daily_pledges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  logical_date DATE NOT NULL,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  league TEXT NOT NULL CHECK (league IN ('WORKER', 'FULLTIME')),
  message TEXT NOT NULL CHECK (char_length(message) BETWEEN 2 AND 60),
  cheer_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (logical_date, user_id)
);

CREATE INDEX IF NOT EXISTS idx_lounge_daily_pledges_date
  ON vertical_housing.lounge_daily_pledges (logical_date, created_at DESC);

-- 4. 실시간 활동 피드 (자동 기록)
CREATE TABLE IF NOT EXISTS vertical_housing.lounge_activity_feed (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  activity_type TEXT NOT NULL CHECK (activity_type IN ('OX_GRADUATED', 'ROUND_DONE', 'PAGE_SCAN', 'STREAK_MILESTONE')),
  summary_text TEXT NOT NULL CHECK (char_length(summary_text) BETWEEN 2 AND 120),
  cheer_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lounge_activity_feed_recent
  ON vertical_housing.lounge_activity_feed (created_at DESC);

-- 5. 원탭 응원 기록 (중복 응원 토글)
CREATE TABLE IF NOT EXISTS vertical_housing.lounge_cheers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  target_type TEXT NOT NULL CHECK (target_type IN ('PLEDGE', 'FEED')),
  target_id UUID NOT NULL,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (target_type, target_id, user_id)
);

-- ============================================================================
-- RLS 활성화 & 보안 정책 (쓰기는 (select auth.uid()) = user_id 엄격 강제)
-- ============================================================================
ALTER TABLE vertical_housing.lounge_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE vertical_housing.lounge_weekly_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE vertical_housing.lounge_daily_pledges ENABLE ROW LEVEL SECURITY;
ALTER TABLE vertical_housing.lounge_activity_feed ENABLE ROW LEVEL SECURITY;
ALTER TABLE vertical_housing.lounge_cheers ENABLE ROW LEVEL SECURITY;

-- lounge_profiles
DROP POLICY IF EXISTS lounge_profiles_select ON vertical_housing.lounge_profiles;
CREATE POLICY lounge_profiles_select ON vertical_housing.lounge_profiles
  FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS lounge_profiles_insert ON vertical_housing.lounge_profiles;
CREATE POLICY lounge_profiles_insert ON vertical_housing.lounge_profiles
  FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS lounge_profiles_update ON vertical_housing.lounge_profiles;
CREATE POLICY lounge_profiles_update ON vertical_housing.lounge_profiles
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

-- lounge_weekly_scores
DROP POLICY IF EXISTS lounge_weekly_scores_select ON vertical_housing.lounge_weekly_scores;
CREATE POLICY lounge_weekly_scores_select ON vertical_housing.lounge_weekly_scores
  FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS lounge_weekly_scores_insert ON vertical_housing.lounge_weekly_scores;
CREATE POLICY lounge_weekly_scores_insert ON vertical_housing.lounge_weekly_scores
  FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS lounge_weekly_scores_update ON vertical_housing.lounge_weekly_scores;
CREATE POLICY lounge_weekly_scores_update ON vertical_housing.lounge_weekly_scores
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

-- lounge_daily_pledges
DROP POLICY IF EXISTS lounge_daily_pledges_select ON vertical_housing.lounge_daily_pledges;
CREATE POLICY lounge_daily_pledges_select ON vertical_housing.lounge_daily_pledges
  FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS lounge_daily_pledges_insert ON vertical_housing.lounge_daily_pledges;
CREATE POLICY lounge_daily_pledges_insert ON vertical_housing.lounge_daily_pledges
  FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS lounge_daily_pledges_update ON vertical_housing.lounge_daily_pledges;
CREATE POLICY lounge_daily_pledges_update ON vertical_housing.lounge_daily_pledges
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

-- lounge_activity_feed
DROP POLICY IF EXISTS lounge_activity_feed_select ON vertical_housing.lounge_activity_feed;
CREATE POLICY lounge_activity_feed_select ON vertical_housing.lounge_activity_feed
  FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS lounge_activity_feed_insert ON vertical_housing.lounge_activity_feed;
CREATE POLICY lounge_activity_feed_insert ON vertical_housing.lounge_activity_feed
  FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);

-- lounge_cheers
DROP POLICY IF EXISTS lounge_cheers_select ON vertical_housing.lounge_cheers;
CREATE POLICY lounge_cheers_select ON vertical_housing.lounge_cheers
  FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS lounge_cheers_insert ON vertical_housing.lounge_cheers;
CREATE POLICY lounge_cheers_insert ON vertical_housing.lounge_cheers
  FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS lounge_cheers_delete ON vertical_housing.lounge_cheers;
CREATE POLICY lounge_cheers_delete ON vertical_housing.lounge_cheers
  FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

-- ============================================================================
-- 원자적 RPC 1: 학습 활동 기록 · 주간 점수 증가 · 스트릭 3일 달성(+10 PMP 상한 공유)
-- ============================================================================
CREATE OR REPLACE FUNCTION vertical_housing.rpc_record_lounge_activity(
  p_user_id UUID,
  p_activity_type TEXT,
  p_count INT,
  p_summary_text TEXT,
  p_week_key TEXT,
  p_logical_date DATE,
  p_default_nickname TEXT DEFAULT '수험생_0000'
)
RETURNS TABLE(total_score INT, streak_days INT, granted_pmp BIGINT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_housing, economy
AS $$
DECLARE
  v_safe_count INT := GREATEST(1, LEAST(COALESCE(p_count, 1), 50));
  v_league TEXT := 'WORKER';
  v_prev_date DATE;
  v_streak INT := 0;
  v_add_ox INT := 0;
  v_add_round INT := 0;
  v_add_scan INT := 0;
  v_points INT := 0;
  v_total_score INT := 0;
  v_granted BIGINT := 0;
  v_pmp_row RECORD;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('lounge_act_' || p_user_id::text));

  INSERT INTO vertical_housing.lounge_profiles (user_id, league, nickname, streak_days, last_active_logical_date, updated_at)
  VALUES (p_user_id, 'WORKER', LEFT(COALESCE(NULLIF(trim(p_default_nickname), ''), '수험생_0000'), 12), 1, p_logical_date, NOW())
  ON CONFLICT (user_id) DO NOTHING;

  SELECT lp.league, lp.last_active_logical_date, lp.streak_days
    INTO v_league, v_prev_date, v_streak
  FROM vertical_housing.lounge_profiles lp
  WHERE lp.user_id = p_user_id
  FOR UPDATE;

  IF v_prev_date IS NULL THEN
    v_streak := 1;
  ELSIF v_prev_date = p_logical_date THEN
    v_streak := GREATEST(1, v_streak);
  ELSIF v_prev_date = (p_logical_date - 1) THEN
    v_streak := v_streak + 1;
  ELSE
    v_streak := 1;
  END IF;

  UPDATE vertical_housing.lounge_profiles
  SET streak_days = v_streak,
      last_active_logical_date = p_logical_date,
      updated_at = NOW()
  WHERE user_id = p_user_id;

  IF p_activity_type = 'OX_GRADUATED' THEN
    v_add_ox := v_safe_count;
    v_points := v_safe_count * 3;
  ELSIF p_activity_type = 'ROUND_DONE' THEN
    v_add_round := v_safe_count;
    v_points := v_safe_count * 5;
  ELSIF p_activity_type = 'PAGE_SCAN' THEN
    v_add_scan := v_safe_count;
    v_points := v_safe_count * 4;
  ELSE
    v_points := 0;
  END IF;

  INSERT INTO vertical_housing.lounge_weekly_scores (
    week_key, user_id, league,
    ox_graduated_count, rounds_completed_count, scans_count, pledge_days_count, total_score, updated_at
  )
  VALUES (
    p_week_key, p_user_id, v_league,
    v_add_ox, v_add_round, v_add_scan, 0, v_points, NOW()
  )
  ON CONFLICT (week_key, user_id) DO UPDATE
    SET league = EXCLUDED.league,
        ox_graduated_count = vertical_housing.lounge_weekly_scores.ox_graduated_count + EXCLUDED.ox_graduated_count,
        rounds_completed_count = vertical_housing.lounge_weekly_scores.rounds_completed_count + EXCLUDED.rounds_completed_count,
        scans_count = vertical_housing.lounge_weekly_scores.scans_count + EXCLUDED.scans_count,
        total_score = vertical_housing.lounge_weekly_scores.total_score + EXCLUDED.total_score,
        updated_at = NOW()
  RETURNING vertical_housing.lounge_weekly_scores.total_score INTO v_total_score;

  IF p_activity_type IN ('OX_GRADUATED', 'ROUND_DONE', 'PAGE_SCAN', 'STREAK_MILESTONE')
     AND char_length(trim(COALESCE(p_summary_text, ''))) >= 2 THEN
    INSERT INTO vertical_housing.lounge_activity_feed (user_id, activity_type, summary_text)
    VALUES (p_user_id, p_activity_type, LEFT(trim(p_summary_text), 120));
  END IF;

  -- 연속 스트릭 정확히 3일 첫 달성 시 +10 PMP (일일 300 PMP 상한 공유, 전날에서 넘어온 순간에만 1회)
  IF v_prev_date IS DISTINCT FROM p_logical_date AND v_streak = 3 THEN
    SELECT * INTO v_pmp_row
    FROM economy.grant_vertical_pmp_capped(
      p_user_id,
      10,
      300,
      'VERTICAL_HOUSING_STUDY',
      '함께 달리기 주간 3일 연속 스트릭 보상',
      jsonb_build_object('lounge_bonus', 'streak_3d', 'logical_date', p_logical_date::text)
    );
    v_granted := COALESCE(v_pmp_row.granted_pmp, 0);
    INSERT INTO vertical_housing.lounge_activity_feed (user_id, activity_type, summary_text)
    VALUES (p_user_id, 'STREAK_MILESTONE', '3일 연속 학습 스트릭 달성');
  END IF;

  RETURN QUERY SELECT v_total_score, v_streak, v_granted;
END;
$$;

REVOKE EXECUTE ON FUNCTION vertical_housing.rpc_record_lounge_activity(UUID, TEXT, INT, TEXT, TEXT, DATE, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vertical_housing.rpc_record_lounge_activity(UUID, TEXT, INT, TEXT, TEXT, DATE, TEXT) TO service_role;

-- ============================================================================
-- 원자적 RPC 2: 오늘의 한 줄 다짐 작성/수정 (일 1회 첫 작성 시 +2점 · +10 PMP 상한 공유)
-- ============================================================================
CREATE OR REPLACE FUNCTION vertical_housing.rpc_upsert_daily_pledge(
  p_user_id UUID,
  p_logical_date DATE,
  p_week_key TEXT,
  p_message TEXT,
  p_default_nickname TEXT DEFAULT '수험생_0000'
)
RETURNS TABLE(pledge_id UUID, is_first_today BOOLEAN, granted_pmp BIGINT, total_score INT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_housing, economy
AS $$
DECLARE
  v_clean TEXT := trim(COALESCE(p_message, ''));
  v_league TEXT := 'WORKER';
  v_existing_id UUID;
  v_pledge_id UUID;
  v_is_first BOOLEAN := FALSE;
  v_granted BIGINT := 0;
  v_total_score INT := 0;
  v_pmp_row RECORD;
BEGIN
  IF char_length(v_clean) < 2 OR char_length(v_clean) > 60 THEN
    RAISE EXCEPTION '한 줄 다짐은 2자 이상 60자 이하로 입력해 주세요.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('lounge_pledge_' || p_user_id::text || '_' || p_logical_date::text));

  INSERT INTO vertical_housing.lounge_profiles (user_id, league, nickname, streak_days, updated_at)
  VALUES (p_user_id, 'WORKER', LEFT(COALESCE(NULLIF(trim(p_default_nickname), ''), '수험생_0000'), 12), 0, NOW())
  ON CONFLICT (user_id) DO NOTHING;

  SELECT lp.league INTO v_league
  FROM vertical_housing.lounge_profiles lp
  WHERE lp.user_id = p_user_id;

  SELECT dp.id INTO v_existing_id
  FROM vertical_housing.lounge_daily_pledges dp
  WHERE dp.logical_date = p_logical_date AND dp.user_id = p_user_id
  FOR UPDATE;

  IF v_existing_id IS NULL THEN
    v_is_first := TRUE;
    INSERT INTO vertical_housing.lounge_daily_pledges (logical_date, user_id, league, message)
    VALUES (p_logical_date, p_user_id, v_league, v_clean)
    RETURNING id INTO v_pledge_id;

    INSERT INTO vertical_housing.lounge_weekly_scores (
      week_key, user_id, league, pledge_days_count, total_score, updated_at
    )
    VALUES (p_week_key, p_user_id, v_league, 1, 2, NOW())
    ON CONFLICT (week_key, user_id) DO UPDATE
      SET league = EXCLUDED.league,
          pledge_days_count = vertical_housing.lounge_weekly_scores.pledge_days_count + 1,
          total_score = vertical_housing.lounge_weekly_scores.total_score + 2,
          updated_at = NOW()
    RETURNING vertical_housing.lounge_weekly_scores.total_score INTO v_total_score;

    SELECT * INTO v_pmp_row
    FROM economy.grant_vertical_pmp_capped(
      p_user_id,
      10,
      300,
      'VERTICAL_HOUSING_STUDY',
      '함께 달리기 오늘의 한 줄 다짐 보상',
      jsonb_build_object('lounge_bonus', 'daily_pledge', 'logical_date', p_logical_date::text)
    );
    v_granted := COALESCE(v_pmp_row.granted_pmp, 0);
  ELSE
    v_is_first := FALSE;
    UPDATE vertical_housing.lounge_daily_pledges
    SET message = v_clean, league = v_league
    WHERE id = v_existing_id
    RETURNING id INTO v_pledge_id;

    SELECT COALESCE(ws.total_score, 0) INTO v_total_score
    FROM vertical_housing.lounge_weekly_scores ws
    WHERE ws.week_key = p_week_key AND ws.user_id = p_user_id;
  END IF;

  RETURN QUERY SELECT v_pledge_id, v_is_first, v_granted, COALESCE(v_total_score, 0);
END;
$$;

REVOKE EXECUTE ON FUNCTION vertical_housing.rpc_upsert_daily_pledge(UUID, DATE, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vertical_housing.rpc_upsert_daily_pledge(UUID, DATE, TEXT, TEXT, TEXT) TO service_role;

-- ============================================================================
-- 원자적 RPC 3: 원탭 응원 토글 (중복 방지 + cheer_count 원자 증감)
-- ============================================================================
CREATE OR REPLACE FUNCTION vertical_housing.rpc_toggle_lounge_cheer(
  p_user_id UUID,
  p_target_type TEXT,
  p_target_id UUID
)
RETURNS TABLE(cheered BOOLEAN, cheer_count INT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_housing, economy
AS $$
DECLARE
  v_deleted_id UUID;
  v_cheered BOOLEAN := FALSE;
  v_new_count INT := 0;
BEGIN
  IF p_target_type NOT IN ('PLEDGE', 'FEED') THEN
    RAISE EXCEPTION '잘못된 응원 대상 유형입니다.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('lounge_cheer_' || p_target_type || '_' || p_target_id::text));

  DELETE FROM vertical_housing.lounge_cheers lc
  WHERE lc.target_type = p_target_type
    AND lc.target_id = p_target_id
    AND lc.user_id = p_user_id
  RETURNING lc.id INTO v_deleted_id;

  IF v_deleted_id IS NOT NULL THEN
    v_cheered := FALSE;
    IF p_target_type = 'PLEDGE' THEN
      UPDATE vertical_housing.lounge_daily_pledges
      SET cheer_count = GREATEST(0, cheer_count - 1)
      WHERE id = p_target_id
      RETURNING vertical_housing.lounge_daily_pledges.cheer_count INTO v_new_count;
    ELSE
      UPDATE vertical_housing.lounge_activity_feed
      SET cheer_count = GREATEST(0, cheer_count - 1)
      WHERE id = p_target_id
      RETURNING vertical_housing.lounge_activity_feed.cheer_count INTO v_new_count;
    END IF;
  ELSE
    v_cheered := TRUE;
    INSERT INTO vertical_housing.lounge_cheers (target_type, target_id, user_id)
    VALUES (p_target_type, p_target_id, p_user_id);

    IF p_target_type = 'PLEDGE' THEN
      UPDATE vertical_housing.lounge_daily_pledges
      SET cheer_count = cheer_count + 1
      WHERE id = p_target_id
      RETURNING vertical_housing.lounge_daily_pledges.cheer_count INTO v_new_count;
    ELSE
      UPDATE vertical_housing.lounge_activity_feed
      SET cheer_count = cheer_count + 1
      WHERE id = p_target_id
      RETURNING vertical_housing.lounge_activity_feed.cheer_count INTO v_new_count;
    END IF;
  END IF;

  RETURN QUERY SELECT v_cheered, COALESCE(v_new_count, 0);
END;
$$;

REVOKE EXECUTE ON FUNCTION vertical_housing.rpc_toggle_lounge_cheer(UUID, TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION vertical_housing.rpc_toggle_lounge_cheer(UUID, TEXT, UUID) TO service_role;
