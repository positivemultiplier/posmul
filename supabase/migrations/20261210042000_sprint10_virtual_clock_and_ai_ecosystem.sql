-- ==============================================================================
-- Sprint 10: PosMul Game Studio GDD v1.0 기반 가상 시계(1x~30x) + 4계층 AI 생태계
-- - vertical_game 스키마 100% 격리, 모든 신규 테이블 RLS ON
-- - 배속 전환 시 소급 자원 폭증 0.00% 보장 (accumulated_game_seconds 누적 모델)
-- - 비차단 CAS AI 틱 리스 + FOR UPDATE SKIP LOCKED 행군 경합 방지
-- - AI 세력의 기부 성채 DONATED 확정 영구 차단 트리거
-- - S1 연대기 신규 주연 4인(장각·손견·원소 5★·동탁) 시드
-- ==============================================================================

-- 1. seasons 가상 시계 & CAS 리스 컬럼 확장
ALTER TABLE vertical_game.seasons
    ADD COLUMN IF NOT EXISTS season_number INT NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS accumulated_game_seconds DOUBLE PRECISION NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS speed_changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    ADD COLUMN IF NOT EXISTS is_test_sandbox BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS active_user_override INT,
    ADD COLUMN IF NOT EXISTS ai_tick_lease_until TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS ai_tick_lease_owner TEXT;

-- 2. players 가상 동기화 & AI 계층 티어 컬럼 확장
ALTER TABLE vertical_game.players
    ADD COLUMN IF NOT EXISTS last_synced_game_seconds DOUBLE PRECISION NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS ai_tier TEXT;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_players_ai_tier'
          AND conrelid = 'vertical_game.players'::regclass
    ) THEN
        ALTER TABLE vertical_game.players
            ADD CONSTRAINT chk_players_ai_tier
            CHECK (ai_tier IS NULL OR ai_tier IN ('L1_EMPIRE', 'L2_WARLORD', 'L3_GIMMICK'));
    END IF;
END $$;

-- 3. hex_tiles AOI 청크 컬럼 & 인덱스 (10x10 청크 구독 대비)
ALTER TABLE vertical_game.hex_tiles
    ADD COLUMN IF NOT EXISTS chunk_x INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS chunk_y INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

UPDATE vertical_game.hex_tiles
SET chunk_x = FLOOR(q::NUMERIC / 10)::INT,
    chunk_y = FLOOR(r::NUMERIC / 10)::INT
WHERE chunk_x = 0 AND chunk_y = 0 AND (q >= 10 OR r >= 10 OR q < 0 OR r < 0);

CREATE INDEX IF NOT EXISTS idx_hex_tiles_season_chunk
    ON vertical_game.hex_tiles (season_id, chunk_x, chunk_y);

-- 4. marches 동시 정산 보호 컬럼
ALTER TABLE vertical_game.marches
    ADD COLUMN IF NOT EXISTS resolving_until TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_marches_arrives_status
    ON vertical_game.marches (season_id, status, arrives_at);

-- 5. 4계층 살아있는 AI 생태계 테이블 (RLS ON)
CREATE TABLE IF NOT EXISTS vertical_game.ai_factions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    season_id UUID NOT NULL REFERENCES vertical_game.seasons(id) ON DELETE CASCADE,
    player_id UUID NOT NULL REFERENCES vertical_game.players(id) ON DELETE CASCADE UNIQUE,
    tier TEXT NOT NULL CHECK (tier IN ('L1_EMPIRE', 'L2_WARLORD', 'L3_GIMMICK')),
    persona_code TEXT NOT NULL,
    display_title TEXT NOT NULL,
    doctrine TEXT NOT NULL DEFAULT 'BALANCED',
    aggression NUMERIC(4, 2) NOT NULL DEFAULT 0.50 CHECK (aggression BETWEEN 0 AND 1),
    diplomacy_open BOOLEAN NOT NULL DEFAULT false,
    retreat_threshold_users INT,
    is_retired BOOLEAN NOT NULL DEFAULT false,
    last_llm_directive_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS vertical_game.ai_diplomacy_relations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    season_id UUID NOT NULL REFERENCES vertical_game.seasons(id) ON DELETE CASCADE,
    ai_faction_id UUID NOT NULL REFERENCES vertical_game.ai_factions(id) ON DELETE CASCADE,
    target_alliance_id UUID REFERENCES vertical_game.alliances(id) ON DELETE CASCADE,
    target_player_id UUID REFERENCES vertical_game.players(id) ON DELETE CASCADE,
    trust_score INT NOT NULL DEFAULT 0 CHECK (trust_score BETWEEN -100 AND 100),
    active_pact_code TEXT CHECK (active_pact_code IS NULL OR active_pact_code IN ('NAP_24H', 'JOINT_SIEGE', 'BORDER_TRADE', 'TRIBUTE_PEACE')),
    pact_expires_at TIMESTAMPTZ,
    betrayal_count INT NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_ai_diplomacy_target CHECK (target_alliance_id IS NOT NULL OR target_player_id IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS vertical_game.ai_strategic_directives (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    season_id UUID NOT NULL REFERENCES vertical_game.seasons(id) ON DELETE CASCADE,
    ai_faction_id UUID NOT NULL REFERENCES vertical_game.ai_factions(id) ON DELETE CASCADE,
    issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    valid_until TIMESTAMPTZ NOT NULL,
    directive_type TEXT NOT NULL CHECK (directive_type IN ('EXPAND', 'SIEGE_CITY', 'DEFEND_BORDER', 'DIPLOMACY', 'RETREAT_AND_RECOVER')),
    target_q INT,
    target_r INT,
    target_city_id UUID REFERENCES vertical_game.cities(id) ON DELETE SET NULL,
    proclamation_ko TEXT NOT NULL,
    source_layer TEXT NOT NULL DEFAULT 'RULE_ENGINE' CHECK (source_layer IN ('RULE_ENGINE', 'LLM_FLASH_LITE')),
    token_cost_estimate INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS vertical_game.ai_tick_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    season_id UUID NOT NULL REFERENCES vertical_game.seasons(id) ON DELETE CASCADE,
    executed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    speed_multiplier NUMERIC(6, 2) NOT NULL,
    active_users INT NOT NULL DEFAULT 0,
    actions_executed INT NOT NULL DEFAULT 0,
    llm_calls INT NOT NULL DEFAULT 0,
    duration_ms INT NOT NULL DEFAULT 0,
    summary TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_ai_factions_season_tier ON vertical_game.ai_factions (season_id, tier);
CREATE INDEX IF NOT EXISTS idx_ai_directives_faction_valid ON vertical_game.ai_strategic_directives (ai_faction_id, valid_until DESC);
CREATE INDEX IF NOT EXISTS idx_ai_tick_logs_season_time ON vertical_game.ai_tick_logs (season_id, executed_at DESC);

ALTER TABLE vertical_game.ai_factions ENABLE ROW LEVEL SECURITY;
ALTER TABLE vertical_game.ai_diplomacy_relations ENABLE ROW LEVEL SECURITY;
ALTER TABLE vertical_game.ai_strategic_directives ENABLE ROW LEVEL SECURITY;
ALTER TABLE vertical_game.ai_tick_logs ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'vertical_game' AND tablename = 'ai_factions' AND policyname = 'ai_factions_select_all') THEN
        CREATE POLICY ai_factions_select_all ON vertical_game.ai_factions FOR SELECT USING (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'vertical_game' AND tablename = 'ai_diplomacy_relations' AND policyname = 'ai_diplomacy_select_all') THEN
        CREATE POLICY ai_diplomacy_select_all ON vertical_game.ai_diplomacy_relations FOR SELECT USING (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'vertical_game' AND tablename = 'ai_strategic_directives' AND policyname = 'ai_directives_select_all') THEN
        CREATE POLICY ai_directives_select_all ON vertical_game.ai_strategic_directives FOR SELECT USING (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'vertical_game' AND tablename = 'ai_tick_logs' AND policyname = 'ai_tick_logs_select_all') THEN
        CREATE POLICY ai_tick_logs_select_all ON vertical_game.ai_tick_logs FOR SELECT USING (true);
    END IF;
END $$;

GRANT SELECT ON vertical_game.ai_factions, vertical_game.ai_diplomacy_relations, vertical_game.ai_strategic_directives, vertical_game.ai_tick_logs TO anon, authenticated;
GRANT ALL ON vertical_game.ai_factions, vertical_game.ai_diplomacy_relations, vertical_game.ai_strategic_directives, vertical_game.ai_tick_logs TO service_role;

-- 6. AI 세력의 기부 성채 DONATED 전이 영구 차단 가드레일 (법무·경제 레드라인)
CREATE OR REPLACE FUNCTION vertical_game.fn_block_ai_city_donated()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_faction TEXT;
BEGIN
    IF NEW.status = 'DONATED' AND NEW.owner_player_id IS NOT NULL THEN
        SELECT faction_type INTO v_faction
        FROM vertical_game.players
        WHERE id = NEW.owner_player_id;

        IF v_faction = 'AI' THEN
            RAISE EXCEPTION 'AI 세력(%)은 기부 성채 DONATED 확정에 진입할 수 없습니다.', NEW.owner_player_id;
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_block_ai_city_donated ON vertical_game.cities;
CREATE TRIGGER trg_block_ai_city_donated
    BEFORE INSERT OR UPDATE OF status, owner_player_id
    ON vertical_game.cities
    FOR EACH ROW
    EXECUTE FUNCTION vertical_game.fn_block_ai_city_donated();

-- 7. 현재 누적 가상 초(game_seconds) 계산 함수
CREATE OR REPLACE FUNCTION vertical_game.fn_current_game_seconds(p_season_id UUID)
RETURNS DOUBLE PRECISION
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
    v_acc DOUBLE PRECISION;
    v_changed TIMESTAMPTZ;
    v_speed DOUBLE PRECISION;
BEGIN
    SELECT accumulated_game_seconds, speed_changed_at, speed_multiplier::DOUBLE PRECISION
    INTO v_acc, v_changed, v_speed
    FROM vertical_game.seasons
    WHERE id = p_season_id;

    IF NOT FOUND THEN
        RETURN 0;
    END IF;

    RETURN v_acc + GREATEST(0, EXTRACT(EPOCH FROM (now() - v_changed))) * v_speed;
END;
$$;

-- 8. 원자적 배속 전환 RPC (누적 가상 초 스냅샷 + 진행 중 행군/수성 잔여시간 비율 리스케일링)
CREATE OR REPLACE FUNCTION vertical_game.rpc_set_season_speed(
    p_season_id UUID,
    p_new_speed NUMERIC,
    p_allow_live BOOLEAN DEFAULT false
)
RETURNS TABLE (
    season_id UUID,
    previous_speed NUMERIC,
    new_speed NUMERIC,
    accumulated_game_seconds DOUBLE PRECISION,
    rescaled_marches INT,
    rescaled_cities INT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
DECLARE
    v_season vertical_game.seasons%ROWTYPE;
    v_now TIMESTAMPTZ := now();
    v_acc DOUBLE PRECISION;
    v_ratio DOUBLE PRECISION;
    v_marches INT := 0;
    v_cities INT := 0;
BEGIN
    IF p_new_speed NOT IN (1, 5, 10, 30) THEN
        RAISE EXCEPTION '허용되지 않는 배속입니다. (1, 5, 10, 30 중 선택)';
    END IF;

    SELECT * INTO v_season
    FROM vertical_game.seasons
    WHERE id = p_season_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION '시즌을 찾을 수 없습니다: %', p_season_id;
    END IF;

    IF NOT v_season.is_test_sandbox AND NOT p_allow_live THEN
        RAISE EXCEPTION '라이브 프로덕션 시즌에서는 배속 전환이 잠겨 있습니다.';
    END IF;

    v_acc := v_season.accumulated_game_seconds
        + GREATEST(0, EXTRACT(EPOCH FROM (v_now - v_season.speed_changed_at))) * v_season.speed_multiplier::DOUBLE PRECISION;
    v_ratio := v_season.speed_multiplier::DOUBLE PRECISION / p_new_speed::DOUBLE PRECISION;

    UPDATE vertical_game.seasons
    SET accumulated_game_seconds = v_acc,
        speed_multiplier = p_new_speed,
        speed_changed_at = v_now
    WHERE id = p_season_id;

    -- 진행 중인 행군 도착 시각 비율 리스케일링
    UPDATE vertical_game.marches
    SET arrives_at = v_now + make_interval(secs => GREATEST(1, EXTRACT(EPOCH FROM (arrives_at - v_now)) * v_ratio))
    WHERE season_id = p_season_id
      AND status = 'MARCHING'
      AND arrives_at > v_now;
    GET DIAGNOSTICS v_marches = ROW_COUNT;

    -- 수성 중인 성채 확정 시각 비율 리스케일링
    UPDATE vertical_game.cities
    SET hold_confirmed_at = v_now + make_interval(secs => GREATEST(1, EXTRACT(EPOCH FROM (hold_confirmed_at - v_now)) * v_ratio)),
        updated_at = v_now
    WHERE season_id = p_season_id
      AND status = 'HOLDING'
      AND hold_confirmed_at IS NOT NULL
      AND hold_confirmed_at > v_now;
    GET DIAGNOSTICS v_cities = ROW_COUNT;

    RETURN QUERY SELECT p_season_id, v_season.speed_multiplier, p_new_speed, v_acc, v_marches, v_cities;
END;
$$;

-- 9. 테스트 샌드박스 전용 타임워프 RPC (가상 연대기 N시간 즉시 점프)
CREATE OR REPLACE FUNCTION vertical_game.rpc_warp_season_time(
    p_season_id UUID,
    p_delta_hours NUMERIC
)
RETURNS TABLE (
    season_id UUID,
    accumulated_game_seconds DOUBLE PRECISION,
    warped_hours NUMERIC
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
DECLARE
    v_season vertical_game.seasons%ROWTYPE;
    v_now TIMESTAMPTZ := now();
    v_acc DOUBLE PRECISION;
    v_delta_real_secs DOUBLE PRECISION;
BEGIN
    IF p_delta_hours <= 0 OR p_delta_hours > 168 THEN
        RAISE EXCEPTION '타임워프 시간은 0 초과 168시간 이하만 허용됩니다.';
    END IF;

    SELECT * INTO v_season
    FROM vertical_game.seasons
    WHERE id = p_season_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION '시즌을 찾을 수 없습니다: %', p_season_id;
    END IF;

    IF NOT v_season.is_test_sandbox THEN
        RAISE EXCEPTION '라이브 시즌에서는 타임워프를 사용할 수 없습니다.';
    END IF;

    v_acc := v_season.accumulated_game_seconds
        + GREATEST(0, EXTRACT(EPOCH FROM (v_now - v_season.speed_changed_at))) * v_season.speed_multiplier::DOUBLE PRECISION
        + (p_delta_hours::DOUBLE PRECISION * 3600.0);

    v_delta_real_secs := (p_delta_hours::DOUBLE PRECISION * 3600.0) / GREATEST(1, v_season.speed_multiplier::DOUBLE PRECISION);

    UPDATE vertical_game.seasons
    SET accumulated_game_seconds = v_acc,
        speed_changed_at = v_now
    WHERE id = p_season_id;

    UPDATE vertical_game.marches
    SET arrives_at = arrives_at - make_interval(secs => v_delta_real_secs)
    WHERE season_id = p_season_id AND status = 'MARCHING';

    UPDATE vertical_game.cities
    SET hold_confirmed_at = hold_confirmed_at - make_interval(secs => v_delta_real_secs),
        updated_at = v_now
    WHERE season_id = p_season_id AND status = 'HOLDING' AND hold_confirmed_at IS NOT NULL;

    RETURN QUERY SELECT p_season_id, v_acc, p_delta_hours;
END;
$$;

-- 10. 비차단 CAS AI 틱 리스 선점 RPC
CREATE OR REPLACE FUNCTION vertical_game.rpc_claim_ai_tick_lease(
    p_season_id UUID,
    p_owner TEXT,
    p_lease_seconds INT DEFAULT 25
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
DECLARE
    v_updated INT := 0;
BEGIN
    UPDATE vertical_game.seasons
    SET ai_tick_lease_until = now() + make_interval(secs => GREATEST(5, LEAST(120, p_lease_seconds))),
        ai_tick_lease_owner = p_owner
    WHERE id = p_season_id
      AND (ai_tick_lease_until IS NULL OR ai_tick_lease_until < now());

    GET DIAGNOSTICS v_updated = ROW_COUNT;
    RETURN v_updated > 0;
END;
$$;

-- 11. 도착 행군 경합 방지 선점 RPC (FOR UPDATE SKIP LOCKED)
CREATE OR REPLACE FUNCTION vertical_game.rpc_claim_arrived_marches(
    p_season_id UUID,
    p_limit INT DEFAULT 50
)
RETURNS SETOF vertical_game.marches
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = vertical_game, public
AS $$
BEGIN
    RETURN QUERY
    WITH picked AS (
        SELECT id
        FROM vertical_game.marches
        WHERE season_id = p_season_id
          AND status = 'MARCHING'
          AND arrives_at <= now()
          AND (resolving_until IS NULL OR resolving_until < now())
        ORDER BY arrives_at ASC
        LIMIT GREATEST(1, LEAST(200, p_limit))
        FOR UPDATE SKIP LOCKED
    )
    UPDATE vertical_game.marches m
    SET resolving_until = now() + interval '15 seconds'
    FROM picked
    WHERE m.id = picked.id
    RETURNING m.*;
END;
$$;

GRANT EXECUTE ON FUNCTION vertical_game.fn_current_game_seconds(UUID) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_set_season_speed(UUID, NUMERIC, BOOLEAN) TO service_role;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_warp_season_time(UUID, NUMERIC) TO service_role;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_claim_ai_tick_lease(UUID, TEXT, INT) TO service_role;
GRANT EXECUTE ON FUNCTION vertical_game.rpc_claim_arrived_marches(UUID, INT) TO service_role;

-- 12. S1 군웅할거 연대기 신규 주연 4인 시드 (장각·손견·원소 5★ 승격·동탁)
INSERT INTO vertical_game.generals (
    code, name, faction, rarity, might, intellect, leadership, speed,
    aptitude_cavalry, aptitude_shield, aptitude_archer, aptitude_spear, aptitude_siege,
    skill_name, skill_type, skill_desc, skill_rate, skill_power
) VALUES
    ('ZHANG_JIAO', '장각', 'QUN', 5, 42, 95, 84, 72, 'B', 'A', 'S', 'A', 'S', '황천의 뇌화', 'ACTIVE',  '적 2인에게 번개와 화염 책략 피해를 가하고 연소 1스택을 부여한다.', 0.45, 1.75),
    ('SUN_JIAN',   '손견', 'WU',  5, 94, 72, 91, 86, 'S', 'A', 'A', 'S', 'B', '강동 맹호돌', 'ACTIVE',  '적 2인에게 강력한 무력 돌격을 가하고 1턴 위협과 파어 상태를 부여한다.', 0.45, 1.78),
    ('YUAN_SHAO',  '원소', 'QUN', 5, 82, 80, 92, 74, 'A', 'A', 'S', 'A', 'S', '사세삼공의 군세', 'COMMAND', '아군 전체 화력을 끌어올리고 2·4턴 적 전체에 화살비와 연소 1스택을 퍼붓는다.', 0.85, 1.58),
    ('DONG_ZHUO',  '동탁', 'QUN', 5, 90, 66, 93, 68, 'S', 'S', 'B', 'A', 'A', '폭정의 철권', 'COMMAND', '적 전체에 2턴 출혈(치유 -35%)을 걸고 자신에게 보호막을 형성한다.', 0.80, 1.55)
ON CONFLICT (code) DO UPDATE SET
    rarity = EXCLUDED.rarity,
    might = EXCLUDED.might,
    intellect = EXCLUDED.intellect,
    leadership = EXCLUDED.leadership,
    speed = EXCLUDED.speed,
    aptitude_cavalry = EXCLUDED.aptitude_cavalry,
    aptitude_shield = EXCLUDED.aptitude_shield,
    aptitude_archer = EXCLUDED.aptitude_archer,
    aptitude_spear = EXCLUDED.aptitude_spear,
    aptitude_siege = EXCLUDED.aptitude_siege,
    skill_name = EXCLUDED.skill_name,
    skill_type = EXCLUDED.skill_type,
    skill_desc = EXCLUDED.skill_desc,
    skill_rate = EXCLUDED.skill_rate,
    skill_power = EXCLUDED.skill_power;

-- 기존 시즌 0 AI 플레이어에 L1_EMPIRE 기본 티어 부여
UPDATE vertical_game.players
SET ai_tier = 'L1_EMPIRE'
WHERE faction_type = 'AI' AND ai_tier IS NULL;
